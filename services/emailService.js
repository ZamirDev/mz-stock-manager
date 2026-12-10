const RESEND_API_KEY = 're_XA1HR78D_GLBZ3zbWLSwmiaFUoiMr5gNT';
const SHOP_EMAIL = 'orders@yourmomshop.com'; // We'll use Resend's test domain for now

export const sendBillEmail = async (customerEmail, billData, pdfBase64) => {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: 'Stock Manager <onboarding@resend.dev>', // Resend test domain
        to: customerEmail,
        subject: `Invoice ${billData.invoiceNo} - Thank you for your purchase!`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #2563eb;">Thank You for Your Purchase!</h2>
            
            <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <p><strong>Invoice Number:</strong> ${billData.invoiceNo}</p>
              <p><strong>Date:</strong> ${new Date(billData.createdAt).toLocaleDateString()}</p>
              <p><strong>Total Amount:</strong> ₹${billData.grandTotal.toFixed(2)}</p>
            </div>

            <h3>Items Purchased:</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f3f4f6;">
                  <th style="padding: 10px; text-align: left; border: 1px solid #e5e7eb;">Item</th>
                  <th style="padding: 10px; text-align: center; border: 1px solid #e5e7eb;">Qty</th>
                  <th style="padding: 10px; text-align: right; border: 1px solid #e5e7eb;">Price</th>
                </tr>
              </thead>
              <tbody>
                ${billData.items.map(item => `
                  <tr>
                    <td style="padding: 10px; border: 1px solid #e5e7eb;">${item.base_name} ${item.color} ${item.size}</td>
                    <td style="padding: 10px; text-align: center; border: 1px solid #e5e7eb;">${item.quantity}</td>
                    <td style="padding: 10px; text-align: right; border: 1px solid #e5e7eb;">₹${item.subtotal.toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div style="margin-top: 20px; padding: 15px; background: #f0f9ff; border-radius: 8px;">
              <p style="margin: 5px 0;"><strong>Subtotal:</strong> ₹${billData.totalAmount.toFixed(2)}</p>
              ${billData.gstAmount > 0 ? `<p style="margin: 5px 0;"><strong>Discount:</strong> -₹${billData.gstAmount.toFixed(2)}</p>` : ''}
              <p style="margin: 5px 0; font-size: 18px; color: #2563eb;"><strong>Total Paid:</strong> ₹${billData.grandTotal.toFixed(2)}</p>
            </div>

            <p style="margin-top: 30px; color: #666;">Please find the detailed invoice attached as PDF.</p>
            
            <p style="margin-top: 30px; color: #666;">Thank you for shopping with us!</p>
          </div>
        `,
        attachments: [
          {
            filename: `invoice_${billData.invoiceNo}.pdf`,
            content: pdfBase64
          }
        ]
      })
    });

    const result = await response.json();
    
    if (!response.ok) {
      throw new Error(result.message || 'Failed to send email');
    }

    return { success: true, data: result };
  } catch (error) {
    console.error('Email error:', error);
    return { success: false, error: error.message };
  }
};