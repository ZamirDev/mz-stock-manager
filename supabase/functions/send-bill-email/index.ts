const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const money = (value: unknown) => `Rs. ${Number(value || 0).toFixed(2)}`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    if (!resendApiKey) {
      throw new Error('Missing RESEND_API_KEY Supabase function secret');
    }

    const { customerEmail, billData, pdfBase64 } = await req.json();

    if (!customerEmail) {
      throw new Error('Customer email is required');
    }

    if (!billData?.invoiceNo || !pdfBase64) {
      throw new Error('Bill data and PDF attachment are required');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Stock Manager <onboarding@resend.dev>',
        to: customerEmail,
        subject: `Invoice ${billData.invoiceNo} - Thank you for your purchase!`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #2563eb;">Thank You for Your Purchase!</h2>

            <div style="background: #f9fafb; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <p><strong>Invoice Number:</strong> ${escapeHtml(billData.invoiceNo)}</p>
              <p><strong>Date:</strong> ${new Date(billData.createdAt).toLocaleDateString('en-IN')}</p>
              <p><strong>Total Amount:</strong> ${money(billData.grandTotal)}</p>
            </div>

            <h3>Items Purchased:</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <thead>
                <tr style="background: #f3f4f6;">
                  <th style="padding: 10px; text-align: left; border: 1px solid #e5e7eb;">Item</th>
                  <th style="padding: 10px; text-align: center; border: 1px solid #e5e7eb;">Qty</th>
                  <th style="padding: 10px; text-align: right; border: 1px solid #e5e7eb;">Total</th>
                </tr>
              </thead>
              <tbody>
                ${(billData.items || []).map((item: Record<string, unknown>) => `
                  <tr>
                    <td style="padding: 10px; border: 1px solid #e5e7eb;">${escapeHtml(`${item.base_name} ${item.color || ''} ${item.size || ''}`.trim())}</td>
                    <td style="padding: 10px; text-align: center; border: 1px solid #e5e7eb;">${escapeHtml(item.quantity)}</td>
                    <td style="padding: 10px; text-align: right; border: 1px solid #e5e7eb;">${money(item.subtotal)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div style="margin-top: 20px; padding: 15px; background: #f0f9ff; border-radius: 8px;">
              <p style="margin: 5px 0;"><strong>Subtotal:</strong> ${money(billData.totalAmount)}</p>
              ${billData.gstAmount > 0 ? `<p style="margin: 5px 0;"><strong>Discount:</strong> -${money(billData.gstAmount)}</p>` : ''}
              <p style="margin: 5px 0; font-size: 18px; color: #2563eb;"><strong>Total Paid:</strong> ${money(billData.grandTotal)}</p>
            </div>

            <p style="margin-top: 30px; color: #666;">Please find the detailed invoice attached as a PDF.</p>
            <p style="margin-top: 30px; color: #666;">Thank you for shopping with us!</p>
          </div>
        `,
        attachments: [
          {
            filename: `invoice_${billData.invoiceNo}.pdf`,
            content: pdfBase64,
          },
        ],
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Resend failed to send email');
    }

    return new Response(JSON.stringify({ success: true, data: result }), {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to send email',
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      },
    );
  }
});
