---
name: LibreOffice HTML to Word conversion
description: A conversion quirk when producing editable review documents from styled HTML in this workspace
---

When converting HTML to DOCX with the available LibreOffice binary, force the Writer import filter (`--infilter='HTML (StarWriter)'`). Without it, HTML can open as Writer/Web and DOCX export reports no compatible filter.

**Why:** The default conversion failed even though LibreOffice could open the HTML; after forcing Writer import, a border on a container became a separate bordered block around every child paragraph and inflated the pagination.

**How to apply:** For future editable review documents, use the Writer HTML import filter and keep decorative borders off wrapper `div` elements; render the resulting DOCX to PDF and inspect at least the cover and a dense page before delivery.

When editing generated DOCX XML without a document library, preserve namespace declarations and original package-manifest serialization. Namespace-aware XML equivalence alone is insufficient for reliable LibreOffice import.

**Why:** Reserializing the document dropped prefix declarations referenced by `mc:Ignorable`; even after preserving the document, prefixed package content-types/relationship manifests prevented LibreOffice from loading the export.

**How to apply:** Make narrow text changes to document-level XML and package manifests. Modify isolated table subtrees only when needed, then verify by opening the DOCX through the actual PDF converter, not just parsing its XML.