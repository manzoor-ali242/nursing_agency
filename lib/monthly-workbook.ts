import { strToU8, zipSync } from "fflate";
import type { MonthlyFinance } from "@/lib/monthly-finance";

type Cell = string | number | { formula:string; value:number };
const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relationships = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageRelationships = "http://schemas.openxmlformats.org/package/2006/relationships";
const contentTypes = "http://schemas.openxmlformats.org/package/2006/content-types";
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function escapeXml(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"")
    .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
    .replaceAll("\r","&#13;");
}

function worksheet(rows: Cell[][], widths: number[]) {
  return `${xml}<worksheet xmlns="${spreadsheet}">
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${widths.map((width,index) => `<col min="${index+1}" max="${index+1}" width="${width}" customWidth="1"/>`).join("")}</cols>
    <sheetData>${rows.map((row,rowIndex) => `<row r="${rowIndex+1}">${row.map((cell,column) => {
      const reference = String.fromCharCode(65 + column) + (rowIndex+1);
      if (typeof cell === "number") return `<c r="${reference}"><v>${cell}</v></c>`;
      if (typeof cell === "object") return `<c r="${reference}"><f>${escapeXml(cell.formula)}</f><v>${cell.value}</v></c>`;
      return `<c r="${reference}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
    }).join("")}</row>`).join("")}</sheetData>
    <autoFilter ref="A1:${String.fromCharCode(64 + widths.length)}${rows.length}"/>
  </worksheet>`;
}

export function monthlyWorkbook(report: MonthlyFinance) {
  const tabs = [
    { name:"Summary", widths:[29,19], rows:[
      ["Month",report.month],["Money in (PKR)",{ formula:'SUMIF(Transactions!F:F,"In",Transactions!G:G)',value:report.received/100 }],
      ["Money out (PKR)",{ formula:'SUMIF(Transactions!F:F,"Out",Transactions!G:G)',value:report.paidOut/100 }],
      ["Net recorded cash (PKR)",{ formula:"B2-B3",value:(report.received-report.paidOut)/100 }],
      ["Salaries paid (PKR)",{ formula:'SUMIF(\'Nurse payments\'!D:D,"Salary",\'Nurse payments\'!F:F)',value:report.salaryPaid/100 }],
      ["Visit pay paid (PKR)",{ formula:'SUMIF(\'Nurse payments\'!D:D,"Visit pay",\'Nurse payments\'!F:F)',value:report.visitsPaid/100 }],
    ] },
    { name:"Transactions", widths:[15,31,31,29,15,15,18,26], rows:[
      ["Date","Type","Record","Reference","Status","Cash direction","Amount (PKR)","Date basis"],
      ...report.entries.map(entry => [entry.date,entry.kind,entry.name,entry.reference,entry.status,entry.direction,entry.amount/100,
        entry.recordedDateAssumed ? "Original record date" : "Payment or posting date"]),
    ] },
    { name:"Nurse payments", widths:[15,27,34,18,23,18,26], rows:[
      ["Paid date","Nurse","Portal email","Source","Reference","Amount (PKR)","Date basis"],
      ...report.nursePayments.map(row => [row.date,row.name,row.email,row.source,row.reference,row.amount/100,
        row.recordedDateAssumed ? "Original record date" : "Actual payment date"]),
    ] },
    { name:"Unpaid visits", widths:[15,27,34,18], rows:[
      ["Visit date","Nurse","Portal email","Amount due (PKR)"],
      ...report.dueVisits.map(row => [row.date,row.name,row.email,row.amount/100]),
    ] },
  ];
  const files = {
    "[Content_Types].xml": `${xml}<Types xmlns="${contentTypes}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
      ${tabs.map((_,i) => `<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}
    </Types>`,
    "_rels/.rels": `${xml}<Relationships xmlns="${packageRelationships}"><Relationship Id="rId1" Type="${relationships}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${xml}<workbook xmlns="${spreadsheet}" xmlns:r="${relationships}"><bookViews><workbookView/></bookViews><sheets>
      ${tabs.map((tab,i) => `<sheet name="${tab.name}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${xml}<Relationships xmlns="${packageRelationships}">
      ${tabs.map((_,i) => `<Relationship Id="rId${i+1}" Type="${relationships}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}
    </Relationships>`,
    ...Object.fromEntries(tabs.map((tab,i) => [`xl/worksheets/sheet${i+1}.xml`,worksheet(tab.rows,tab.widths)])),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([name,value]) => [name,strToU8(value)])));
}
