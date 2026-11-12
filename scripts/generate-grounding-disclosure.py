"""Build editable counsel-review documents using installed LibreOffice.

No third-party Python packages, live provider calls, or application changes.
The PDF is exported from the generated DOCX to preserve matching pagination.
"""
from pathlib import Path
import html
import re
import subprocess
import tempfile
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "documents" / "patent-grounding"
OUTPUT = ROOT / "generated-artifacts" / "patent-grounding"


def markdown_html(text):
    blocks, table = [], []

    def flush_table():
        if not table:
            return
        rows = []
        for index, cells in enumerate(table):
            tag = "th" if index == 0 else "td"
            rows.append("<tr>" + "".join(f"<{tag}>{html.escape(c)}</{tag}>" for c in cells) + "</tr>")
        blocks.append("<table>" + "".join(rows) + "</table>")
        table.clear()

    for line in text.splitlines():
        if line.startswith("|"):
            cells = [cell.strip() for cell in line.strip("|").split("|")]
            if not all(re.fullmatch(r"[-: ]+", cell) for cell in cells):
                table.append(cells)
            continue
        flush_table()
        if not line.strip():
            continue
        heading = re.match(r"^(#{1,3}) (.*)$", line)
        if heading:
            level = len(heading[1])
            blocks.append(f"<h{level}>{html.escape(heading[2])}</h{level}>")
        else:
            escaped = html.escape(line)
            escaped = re.sub(r"^(\[S\d{4}\])", r"<b>\1</b>", escaped)
            blocks.append(f"<p>{escaped}</p>")
    flush_table()
    return "\n".join(blocks)


def add_running_text(path, title, landscape=False):
    """Add real Word page fields and review header without document dependencies."""
    with zipfile.ZipFile(path) as archive:
        files = {name: archive.read(name) for name in archive.namelist()}
    w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
    r = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    # Preserve original namespace declarations: mc:Ignorable contains prefix names
    # in attribute values, which ElementTree does not preserve when reserializing.
    document_xml = files["word/document.xml"].decode()
    document_xml = re.sub(r"<w:(?:headerReference|footerReference)\b[^>]*/>", "", document_xml)
    refs = '<w:headerReference w:type="default" r:id="disclosureHeader"/><w:footerReference w:type="default" r:id="disclosureFooter"/>'
    document_xml = document_xml.replace("<w:sectPr>", f"<w:sectPr>{refs}")
    document_xml = re.sub(
        r"<w:pgMar\b[^>]*/>",
        '<w:pgMar w:top="1224" w:right="1224" w:bottom="1224" w:left="1224" w:header="504" w:footer="504" w:gutter="0"/>',
        document_xml,
    )
    if landscape:
        document_xml = re.sub(r"<w:pgSz\b[^>]*/>", '<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/>', document_xml)
        document_xml = re.sub(r"<w:pgMar\b[^>]*/>", '<w:pgMar w:top="936" w:right="936" w:bottom="936" w:left="936" w:header="432" w:footer="432" w:gutter="0"/>', document_xml)
        ET.register_namespace("w", w)

        def format_table(match):
            table = ET.fromstring(f'<root xmlns:w="{w}">{match[0]}</root>')[0]
            widths = [3100, 2500, 4000, 4368] if "Integration" in title else [1500, 4000, 4100, 4368]
            props = table.find(f"{{{w}}}tblPr")
            if props is None:
                props = ET.SubElement(table, f"{{{w}}}tblPr")
            for name in ["tblW", "tblBorders"]:
                for old in list(props.findall(f"{{{w}}}{name}")):
                    props.remove(old)
            ET.SubElement(props, f"{{{w}}}tblW", {f"{{{w}}}type": "dxa", f"{{{w}}}w": str(sum(widths))})
            borders = ET.SubElement(props, f"{{{w}}}tblBorders")
            for edge in ["top", "left", "bottom", "right", "insideH", "insideV"]:
                ET.SubElement(borders, f"{{{w}}}{edge}", {f"{{{w}}}val": "single", f"{{{w}}}sz": "4", f"{{{w}}}color": "AAB8C4"})
            grid = table.find(f"{{{w}}}tblGrid")
            if grid is not None:
                grid.clear()
                for width in widths:
                    ET.SubElement(grid, f"{{{w}}}gridCol", {f"{{{w}}}w": str(width)})
            for index, row in enumerate(table.findall(f"{{{w}}}tr")):
                row_props = row.find(f"{{{w}}}trPr")
                if row_props is None:
                    row_props = ET.SubElement(row, f"{{{w}}}trPr")
                ET.SubElement(row_props, f"{{{w}}}cantSplit")
                if index == 0:
                    ET.SubElement(row_props, f"{{{w}}}tblHeader")
                for cell, width in zip(row.findall(f"{{{w}}}tc"), widths):
                    cell_props = cell.find(f"{{{w}}}tcPr")
                    if cell_props is None:
                        cell_props = ET.SubElement(cell, f"{{{w}}}tcPr")
                    for old in list(cell_props.findall(f"{{{w}}}tcW")):
                        cell_props.remove(old)
                    ET.SubElement(cell_props, f"{{{w}}}tcW", {f"{{{w}}}type": "dxa", f"{{{w}}}w": str(width)})
                    if index == 0:
                        ET.SubElement(cell_props, f"{{{w}}}shd", {f"{{{w}}}fill": "E8EEF4"})
                    for run in cell.findall(f".//{{{w}}}r"):
                        run_props = run.find(f"{{{w}}}rPr")
                        if run_props is None:
                            run_props = ET.SubElement(run, f"{{{w}}}rPr")
                        for old in list(run_props.findall(f"{{{w}}}sz")):
                            run_props.remove(old)
                        ET.SubElement(run_props, f"{{{w}}}sz", {f"{{{w}}}val": "19"})
            return ET.tostring(table, encoding="unicode")

        document_xml = re.sub(r"<w:tbl>.*?</w:tbl>", format_table, document_xml, flags=re.S)
    files["word/document.xml"] = document_xml.encode()
    header = f'''<w:hdr xmlns:w="{w}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>{html.escape(title)} | COUNSEL-REVIEW DRAFT</w:t></w:r></w:p></w:hdr>'''
    footer = f'''<w:ftr xmlns:w="{w}"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">Not for filing | Page </w:t></w:r><w:fldSimple w:instr="PAGE"/><w:r><w:t xml:space="preserve"> of </w:t></w:r><w:fldSimple w:instr="NUMPAGES"/></w:p></w:ftr>'''
    files["word/disclosureHeader.xml"] = header.encode()
    files["word/disclosureFooter.xml"] = footer.encode()
    rels = files["word/_rels/document.xml.rels"].decode()
    types = files["[Content_Types].xml"].decode()
    for kind in ["Header", "Footer"]:
        rels = rels.replace("</Relationships>", f'<Relationship Id="disclosure{kind}" Type="{r}/{kind.lower()}" Target="disclosure{kind}.xml"/></Relationships>')
        types = types.replace("</Types>", f'<Override PartName="/word/disclosure{kind}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.{kind.lower()}+xml"/></Types>')
    files["word/_rels/document.xml.rels"] = rels.encode()
    files["[Content_Types].xml"] = types.encode()
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in files.items():
            archive.writestr(name, content)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="grounding-disclosure-") as temp:
        profile = Path(temp) / "lo-profile"
        for stem, label in [
            ("supplement", "Grounding Technical Supplement"),
            ("verification", "Grounding Factual Verification"),
            ("integration", "Application Integration Memorandum"),
        ]:
            text = (SOURCE / f"{stem}.md").read_text()
            body = markdown_html(text)
            markup = f'''<!doctype html><html><head><meta charset="utf-8"><title>{label}</title>
<style>
@page {{size:8.5in 11in;margin:.85in .85in .85in .85in;}}
body {{font-family:"Liberation Serif",serif;font-size:11pt;line-height:1.2;color:#17202a;}}
h1 {{font-size:22pt;color:#17324d;margin-top:12pt;margin-bottom:12pt;}}
h2 {{font-size:14pt;color:#17324d;page-break-after:avoid;margin-top:16pt;margin-bottom:7pt;}}
p {{margin:0 0 8pt 0;orphans:2;widows:2;}}
table {{border-collapse:collapse;width:100%;font-size:9pt;table-layout:fixed;}}
th,td {{border:1px solid #9aabb8;padding:5pt;vertical-align:top;overflow-wrap:anywhere;}}
th {{background:#e8eef4;color:#17324d;}}
tr {{page-break-inside:avoid;}}
</style></head><body>{body}</body></html>'''
            source = OUTPUT / f"{stem}.html"
            source.write_text(markup)
            word = OUTPUT / f"{stem}.docx"
            pdf = OUTPUT / f"{stem}.pdf"
            # LibreOffice can report conversion errors with exit status zero.
            # Remove prior exports so existence checks cannot accept stale files.
            word.unlink(missing_ok=True)
            pdf.unlink(missing_ok=True)
            command = ["libreoffice", f"-env:UserInstallation={profile.as_uri()}", "--headless"]
            subprocess.run(command + ["--infilter=HTML (StarWriter)", "--convert-to", "docx:Office Open XML Text", "--outdir", str(OUTPUT), str(source)], check=True)
            if not word.exists():
                raise RuntimeError(f"Word export missing: {word}")
            add_running_text(word, label, landscape=stem in {"verification", "integration"})
            subprocess.run(command + ["--convert-to", "pdf:writer_pdf_Export", "--outdir", str(OUTPUT), str(word)], check=True)
            if not pdf.exists():
                raise RuntimeError(f"PDF export missing: {pdf}")
            with zipfile.ZipFile(word) as archive:
                if archive.testzip() is not None:
                    raise RuntimeError(f"Invalid Word ZIP archive: {word}")
                ET.fromstring(archive.read("word/document.xml"))
            print(f"Generated {word.name} and {pdf.name}")


if __name__ == "__main__":
    main()
