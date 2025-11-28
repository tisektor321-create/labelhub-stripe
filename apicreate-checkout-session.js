export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const nodemailer = require('nodemailer');

  try {
    const { amount, orderId, customerEmail, metadata } = req.body;

    // Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: `LabelHub Shipping Label – ${orderId}`,
            description: `${metadata.weight_lbs}lbs | $${metadata.declared_value_usd} | ${metadata.prepaid_ddp}`,
            metadata: metadata
          },
          unit_amount: amount,
        },
        quantity: 1,
      }],
      mode: 'payment',
      success_url: `${req.headers.origin}/?success=true&orderId=${orderId}`,
      cancel_url: `${req.headers.origin}/?canceled=true`,
      customer_email: customerEmail,
    });

    // Email you the order details
    const transporter = nodemailer.createTransporter({
      service: 'protonmail', // or 'gmail', 'outlook', etc.
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: process.env.EMAIL_USER, // Your email
      subject: `PAID Order #${orderId} – $${amount/100}`,
      html: `
        <h2>New Paid Order #${orderId}</h2>
        <p><strong>Amount:</strong> $${amount/100}</p>
        <p><strong>Customer:</strong> ${customerEmail}</p>
        <hr>
        <h3>Shipper:</h3>
        <p>${metadata.from_name}<br>
        ${metadata.from_address}<br>
        ${metadata.from_company ? metadata.from_company + '<br>' : ''}
        ${metadata.from_email}</p>
        
        <h3>Receiver:</h3>
        <p>${metadata.to_name}<br>
        ${metadata.to_address}<br>
        ${metadata.to_company ? metadata.to_company + '<br>' : ''}
        ${metadata.to_email}</p>
        
        <h3>Package:</h3>
        <p><strong>Weight:</strong> ${metadata.weight_lbs} lbs<br>
        <strong>Dimensions:</strong> ${metadata.length_in}×${metadata.width_in}×${metadata.height_in} in<br>
        <strong>Contents:</strong> ${metadata.contents_description}<br>
        <strong>Value:</strong> $${metadata.declared_value_usd}<br>
        <strong>DDP:</strong> ${metadata.prepaid_ddp}</p>
        
        <p><a href="https://dashboard.stripe.com/payments">View in Stripe Dashboard</a></p>
      `
    };

    await transporter.sendMail(mailOptions);

    res.status(200).json({ sessionId: session.id });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
}