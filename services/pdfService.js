const getJsPDF = () => {
  const jsPDFModule = require('jspdf');
  return jsPDFModule.jsPDF || jsPDFModule.default || jsPDFModule;
};

export const generateBillPDF = (billData) => {
  const JsPDF = getJsPDF();
  const doc = new JsPDF();
  
  // Shop Header
  doc.setFontSize(20);
  doc.setTextColor(37, 99, 235); // Blue
  doc.text('Your Shop Name', 105, 20, { align: 'center' });
  
  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  doc.text('Address Line 1, City, State - 000000', 105, 27, { align: 'center' });
  doc.text('Phone: +91 XXXXXXXXXX | Email: shop@example.com', 105, 32, { align: 'center' });
  
  // Line separator
  doc.setLineWidth(0.5);
  doc.line(20, 38, 190, 38);
  
  // Invoice Details
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text('INVOICE', 20, 48);
  
  doc.setFontSize(10);
  doc.text(`Invoice No: ${billData.invoiceNo}`, 20, 55);
  doc.text(`Date: ${new Date(billData.createdAt).toLocaleDateString('en-IN')}`, 20, 60);
  doc.text(`Payment: ${billData.paymentMethod}`, 20, 65);
  
  // Customer Details (if available)
  if (billData.customerPhone || billData.customerEmail) {
    doc.text('Bill To:', 130, 55);
    if (billData.customerPhone) {
      doc.text(`Phone: ${billData.customerPhone}`, 130, 60);
    }
    if (billData.customerEmail) {
      doc.text(`Email: ${billData.customerEmail}`, 130, 65);
    }
  }
  
  // Table Header
  let y = 80;
  doc.setFillColor(243, 244, 246);
  doc.rect(20, y, 170, 8, 'F');
  
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  doc.text('Item', 25, y + 5);
  doc.text('Qty', 120, y + 5);
  doc.text('Price', 145, y + 5);
  doc.text('Total', 170, y + 5);
  
  // Table Items
  y += 12;
  doc.setFontSize(9);
  billData.items.forEach((item) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    
    doc.text(`${item.base_name} ${item.color} ${item.size}`, 25, y);
    doc.text(item.quantity.toString(), 125, y, { align: 'center' });
    doc.text(`₹${item.unit_price.toFixed(2)}`, 150, y, { align: 'right' });
    doc.text(`₹${item.subtotal.toFixed(2)}`, 180, y, { align: 'right' });
    
    y += 7;
  });
  
  // Line before totals
  y += 5;
  doc.line(20, y, 190, y);
  
  // Totals
  y += 10;
  doc.setFontSize(10);
  doc.text('Subtotal:', 130, y);
  doc.text(`₹${billData.totalAmount.toFixed(2)}`, 180, y, { align: 'right' });
  
  if (billData.gstAmount > 0) {
    y += 7;
    doc.text('Discount:', 130, y);
    doc.text(`-₹${billData.gstAmount.toFixed(2)}`, 180, y, { align: 'right' });
  }
  
  // Grand Total
  y += 10;
  doc.setFontSize(12);
  doc.setTextColor(37, 99, 235);
  doc.text('Grand Total:', 130, y);
  doc.text(`₹${billData.grandTotal.toFixed(2)}`, 180, y, { align: 'right' });
  
  // Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 100, 100);
  doc.text('Thank you for your business!', 105, 280, { align: 'center' });
  
  // Return base64
  return doc.output('datauristring').split(',')[1];
};
