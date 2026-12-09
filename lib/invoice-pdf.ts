import { jsPDF } from "jspdf";
import { autoTable, type UserOptions } from "jspdf-autotable";
import { careDate, invoiceIssuer, invoiceNumber, invoiceStatus, pkr, visitLength, type Invoice } from "@/lib/care";

async function asset(path: string) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("The invoice document assets could not be loaded. Try again.");
  return response.arrayBuffer();
}

export async function downloadInvoice(invoice: Invoice) {
  const [font,logo] = await Promise.all([asset("/invoice-font.ttf"),asset("/hcs-logo.webp")]);
  const number = invoiceNumber(invoice.number);
  const pdf = new jsPDF({ orientation:"portrait",unit:"mm",format:"a4",compress:true,putOnlyUsedFonts:true }) as
    jsPDF & { lastAutoTable?: { finalY:number } };
  pdf.setProperties({ title:`Invoice ${number}`,author:invoiceIssuer.name,subject:"Client invoice" });
  const fontFile = "DejaVuSans.ttf";
  let fontString = "";
  const bytes = new Uint8Array(font);
  for (let offset = 0; offset < bytes.length; offset += 16384) fontString += String.fromCharCode(...bytes.subarray(offset,offset + 16384));
  pdf.addFileToVFS(fontFile,btoa(fontString));
  pdf.addFont(fontFile,"Invoice","normal");
  pdf.setFont("Invoice");

  const ink = "#17333b";
  const teal = "#00675d";
  const firstPageWidth = pdf.internal.pageSize.getWidth();
  const margin = 15;
  const right = firstPageWidth - margin;
  pdf.setFillColor(teal);
  pdf.rect(0,0,firstPageWidth,3,"F");
  pdf.addImage(new Uint8Array(logo),"WEBP",margin,13,13,13);
  pdf.setTextColor(ink);
  pdf.setFontSize(14);
  pdf.text(invoiceIssuer.name,32,19);
  pdf.setFontSize(8.5);
  pdf.text([...invoiceIssuer.address,invoiceIssuer.phone],32,25);
  pdf.setTextColor(teal);
  pdf.setFontSize(20);
  pdf.text("INVOICE",right,19,{ align:"right" });
  pdf.setFontSize(11);
  pdf.text(number,right,25,{ align:"right" });
  pdf.setFontSize(9);
  pdf.text(invoiceStatus(invoice),right,31,{ align:"right" });

  const y = () => pdf.lastAutoTable?.finalY ?? 41;
  function table(options: UserOptions) {
    autoTable(pdf,{
      startY:y() + 4,margin:{ top:15,right:margin,bottom:17,left:margin },
      styles:{ font:"Invoice",fontStyle:"normal",fontSize:9,cellPadding:3,textColor:ink },
      headStyles:{ fillColor:teal,textColor:"#ffffff",fontStyle:"normal" },
      rowPageBreak:"avoid",
      ...options,
    });
  }

  const billTo = [invoice.billed_to,invoice.billing_address || invoice.billing_area,invoice.billing_phone,invoice.billing_email].filter(Boolean);
  const references = [
    `Invoice date  ${careDate(invoice.invoice_date ?? invoice.issued_at)}`,
    `Due date  ${careDate(invoice.due_date)}`,
    invoice.billing_only ? "" : `Care reference  ${invoice.request_id.slice(0,8).toUpperCase()}`,
    invoice.billing_reference ? `Customer reference  ${invoice.billing_reference}` : "",
  ].filter(Boolean);
  table({ head:[["Billed to","Invoice details"]],body:[[billTo.join("\n"),references.join("\n")]],columnStyles:{ 0:{ cellWidth:100 } } });

  if (invoice.visit) {
    const visit = invoice.visit;
    table({ head:[["Booked nurse visit","Appointment","Duration","Client rate"]],body:[[
      [visit.nurse_name,visit.qualification].join("\n"),
      [careDate(visit.starts_at,true),careDate(visit.ends_at,true)].join("\n"),
      visitLength(visit.minutes),`${pkr(visit.hourly_minor)}/hour`,
    ]] });
  }
  table({
    head:[["Description","Qty","Unit","Unit rate","Amount"]],
    body:invoice.items.map(item => [item.description,item.quantity,item.unit,pkr(item.amount_minor),pkr(item.quantity * item.amount_minor)]),
    columnStyles:{ 1:{ cellWidth:12,halign:"right" },2:{ cellWidth:29 },3:{ cellWidth:36,halign:"right" },4:{ cellWidth:42,halign:"right" } },
  });

  const totals: string[][] = [];
  if (invoice.discount_minor) totals.push(["Subtotal",pkr(invoice.total_minor + invoice.discount_minor)],["Discount",pkr(invoice.discount_minor)]);
  totals.push(["Invoice total",pkr(invoice.total_minor)],["Payments recorded",pkr(invoice.paid_minor)],
    ["Balance due",invoice.voided_at ? "—" : pkr(invoice.total_minor - invoice.paid_minor)]);
  table({ body:totals,tableWidth:85,margin:{ top:15,left:right-85,right:margin,bottom:17 },columnStyles:{ 1:{ halign:"right" } } });

  if (invoice.payments.length) {
    table({ head:[["Payment date","Method","Reference","Amount","Status"]],body:invoice.payments.map(payment => [
      careDate(payment.paid_date),payment.method,payment.reference || "—",pkr(payment.amount_minor),payment.reversed_at ? "Reversed" : "Recorded",
    ]) });
  }
  if (invoice.note) table({ head:[["Notes and payment instructions"]],body:[[invoice.note]] });
  if (invoice.voided_at) table({ head:[["Void record"]],body:[[`Voided ${careDate(invoice.voided_at)}. ${invoice.void_reason}`]] });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFont("Invoice");
    pdf.setFontSize(8);
    pdf.setTextColor(ink);
    const footer = pdf.internal.pageSize.getHeight() - 8;
    pdf.text(`${invoiceIssuer.name}   ·   ${number}`,margin,footer);
    pdf.text(`${page} / ${pages}`,right,footer,{ align:"right" });
  }
  pdf.save(`${number}.pdf`);
}
