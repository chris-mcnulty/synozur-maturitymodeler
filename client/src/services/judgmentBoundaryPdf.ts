import jsPDF from "jspdf";
import { loadAvenirFonts, applyAvenirFonts } from "./pdfFonts";
import { TaggedPdf, finalizeTaggedPdf } from "./pdfAccessibility";
import { recordSections, evaluateRecord, type DecisionInput } from "@shared/interactives/judgment-boundary/engine";

/** Readable two-column layout; never shrink text to force a one-page record. */
export async function generateJudgmentPdf(record: DecisionInput, company?: string) {
  const result = evaluateRecord(record), c = result.config;
  const doc = new jsPDF({unit:"mm",format:"a4",compress:true});
  applyAvenirFonts(doc,await loadAvenirFonts());
  const tags = new TaggedPdf(doc);
  const sections = recordSections(record,company);
  const left = 14, columnWidth = 87, second = 109, bottom = 280;
  let x = left, y = 17, column = 0;
  const advance = () => {
    if (column === 0) {column=1;x=second;y=17;}
    else {tags.addPage();column=0;x=left;y=17;}
  };
  const line = (value: string, heading = false) => {
    doc.setFont("Avenir",heading?"bold":"normal");
    doc.setFontSize(heading?11:9.5);
    doc.setTextColor(heading?84:35,heading?20:35,heading?150:35);
    const lines: string[] = doc.splitTextToSize(value,columnWidth);
    for (const text of lines) {
      if (y + 4.2 > bottom) advance();
      tags.mark(heading?"H2":"P",()=>doc.text(text,x,y),{actualText:text});
      y+=4.2;
    }
    y+=1.1;
  };
  // Text stays in logical reading order in both columns and PDF structure tree.
  for (const section of sections) {
    if (y+18 > bottom) advance();
    tags.group("Sect",()=>{
      line(section.title,true);
      for (const value of section.lines) line(value);
    });
    y+=3;
  }
  return finalizeTaggedPdf(tags,{title:c.copy.recordTitle,author:c.copy.pdfAuthor,lang:"en-US"});
}
export async function downloadJudgmentPdf(record: DecisionInput, company?: string): Promise<void> {
  const result = evaluateRecord(record);
  const pdf = await generateJudgmentPdf(record,company);
  pdf.save(result.config.copy.pdfFilename);
}
