#!/usr/bin/env python3
"""Create an editable DOCX contract template from the legacy XLSX worksheet."""

from __future__ import annotations

import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile

from openpyxl import load_workbook


W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
XML = "http://www.w3.org/XML/1998/namespace"

ET.register_namespace("w", W)
ET.register_namespace("r", R)


def q(namespace: str, name: str) -> str:
    return f"{{{namespace}}}{name}"


def element(parent: ET.Element, name: str, **attributes: str) -> ET.Element:
    return ET.SubElement(
        parent,
        q(W, name),
        {
            key if key.startswith("{") else q(W, key): value
            for key, value in attributes.items()
        },
    )


def add_run(paragraph: ET.Element, text: str, *, bold: bool = False, size: int = 16) -> None:
    run = element(paragraph, "r")
    properties = element(run, "rPr")
    element(properties, "rFonts", ascii="Times New Roman", hAnsi="Times New Roman", eastAsia="Times New Roman")
    if bold:
        element(properties, "b")
    element(properties, "sz", val=str(size))
    element(properties, "szCs", val=str(size))
    text_node = element(run, "t")
    text_node.set(q(XML, "space"), "preserve")
    text_node.text = text


def add_paragraph(
    parent: ET.Element,
    text: str = "",
    *,
    bold: bool = False,
    align: str | None = None,
    size: int = 16,
    before: int = 0,
    after: int = 0,
    keep_next: bool = False,
    page_break_before: bool = False,
    tabbed: tuple[str, str] | None = None,
) -> ET.Element:
    paragraph = element(parent, "p")
    properties = element(paragraph, "pPr")
    if align:
        element(properties, "jc", val=align)
    element(properties, "spacing", before=str(before), after=str(after), line="200", lineRule="auto")
    if keep_next:
        element(properties, "keepNext")
    if page_break_before:
        element(properties, "pageBreakBefore")
    if tabbed:
        tabs = element(properties, "tabs")
        element(tabs, "tab", val="right", pos="11160")
        add_run(paragraph, tabbed[0], bold=bold, size=size)
        tab_run = element(paragraph, "r")
        element(tab_run, "tab")
        add_run(paragraph, tabbed[1], bold=bold, size=size)
    else:
        add_run(paragraph, text, bold=bold, size=size)
    return paragraph


def add_cell(row: ET.Element, lines: list[tuple[str, bool]]) -> None:
    cell = element(row, "tc")
    properties = element(cell, "tcPr")
    element(properties, "tcW", w="5400", type="dxa")
    for text, bold in lines:
        add_paragraph(cell, text, bold=bold, size=16, after=20)


def add_signature_table(body: ET.Element) -> None:
    table = element(body, "tbl")
    properties = element(table, "tblPr")
    element(properties, "tblW", w="10800", type="dxa")
    borders = element(properties, "tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element(borders, edge, val="nil")
    row = element(table, "tr")
    add_cell(
        row,
        [
            ("Продавец", True),
            ("{{ seller_legal_name }}", False),
            ("ИНН/КПП: {{ seller_inn_kpp }}", False),
            ("ОГРН: {{ seller_ogrn }}", False),
            ("БИК: {{ seller_bik }}", False),
            ("Корр. счёт: {{ seller_correspondent_account }}", False),
            ("Расчётный счёт: {{ seller_settlement_account }}", False),
            ("Банк: {{ seller_bank_name }}", False),
            ("Юридический адрес: {{ seller_legal_address }}", False),
            ("Телефон: {{ seller_phone_numbers }}", False),
            ("Генеральный директор: {{ seller_director_name }}", False),
            ("Подпись: ____________________  М.П.", False),
        ],
    )
    add_cell(
        row,
        [
            ("Покупатель", True),
            ("ФИО: {{ customer_full_name }}", False),
            ("Паспорт: {{ customer_passport_number }}", False),
            ("Выдан: {{ customer_passport_issued_by }}", False),
            ("Телефон: {{ customer_phone_number }}", False),
            ("Электронный адрес: {{ customer_email }}", False),
            ("Адрес: {{ customer_address }}", False),
            ("", False),
            ("С техническими характеристиками и конструктивными особенностями ознакомлен(а), инструкцию по эксплуатации и спецификацию получил(а).", False),
            ("Подпись: ____________________", False),
        ],
    )


FORMULA_PLACEHOLDERS = {
    "I77": "{{ production_days }}",
    "B109": "{{ total_amount }}",
    "H111": "{{ prepayment }}",
    "E113": "{{ balance }}",
}

SECTION_ROWS = {10, 35, 76, 107, 135, 215, 260, 267}
PAGE_BREAK_ROWS = {76, 135, 215}


def sheet_row_text(
    worksheet,
    row_number: int,
    replacements: dict[str, str],
    *,
    start_column: int = 1,
    end_column: int | None = None,
) -> str:
    parts: list[str] = []
    for column in range(start_column, (end_column or worksheet.max_column) + 1):
        cell = worksheet.cell(row_number, column)
        if cell.coordinate in replacements:
            value = replacements[cell.coordinate]
        else:
            value = cell.value
            if value is None or (isinstance(value, str) and value.startswith("=")):
                continue
            if isinstance(value, float) and value.is_integer():
                value = str(int(value))
        if value is not None:
            parts.append(str(value).strip())
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


def row_text(worksheet, row_number: int) -> str:
    return sheet_row_text(
        worksheet,
        row_number,
        FORMULA_PLACEHOLDERS,
        start_column=2,
        end_column=12,
    )


COMMON_ATTACHMENT_REPLACEMENTS = {
    **{
        coordinate: "{{ contract_number }}"
        for coordinate in ("F55", "F114", "F172", "F230", "E235", "H292")
    },
    **{
        coordinate: "{{ contract_date }}"
        for coordinate in ("I55", "I114", "I172", "I230", "H235")
    },
    **{
        coordinate: "{{ customer_display_name }}"
        for coordinate in ("G56", "F115", "G173", "G231", "B239", "F294", "D312")
    },
    "F295": "{{ total_amount }}",
}

COMMON_ATTACHMENT_HEADINGS = {1, 3, 59, 61, 122, 133, 147, 159, 175, 233, 234, 263, 265, 292, 298, 350, 352}
COMMON_ATTACHMENT_PAGE_BREAKS = {1, 59, 117, 175, 233, 263, 292, 350}


def append_common_attachment(body: ET.Element, worksheet) -> None:
    for row_number in range(1, 363):
        text = sheet_row_text(
            worksheet,
            row_number,
            COMMON_ATTACHMENT_REPLACEMENTS,
        )
        if not text:
            continue
        heading = row_number in COMMON_ATTACHMENT_HEADINGS
        add_paragraph(
            body,
            text,
            bold=heading,
            align="center" if heading else "both",
            size=16,
            before=60 if heading else 0,
            after=20 if heading else 0,
            keep_next=heading,
            page_break_before=row_number in COMMON_ATTACHMENT_PAGE_BREAKS,
        )


def document_xml(worksheet, attachment_worksheet=None) -> bytes:
    document = ET.Element(q(W, "document"))
    body = element(document, "body")

    add_paragraph(
        body,
        "ДОГОВОР КУПЛИ-ПРОДАЖИ № {{ contract_number }}",
        bold=True,
        align="center",
        size=22,
        after=40,
    )
    add_paragraph(
        body,
        "изделий мебели по индивидуальному заказу",
        bold=True,
        align="center",
        size=18,
        after=80,
    )
    add_paragraph(
        body,
        tabbed=("г. Санкт-Петербург", "{{ contract_date }}"),
        size=16,
        after=80,
    )
    add_paragraph(
        body,
        "{{ seller_legal_name }}, именуемое в дальнейшем «Продавец», в лице генерального директора {{ seller_director_name }}, действующего на основании {{ seller_authority }}, и {{ customer_full_name }}, именуемый(ая) в дальнейшем «Покупатель», с другой стороны, в дальнейшем именуемые «Стороны», заключили настоящий Договор о нижеследующем:",
        align="both",
        size=16,
        after=40,
    )

    for row_number in range(10, 267):
        text = row_text(worksheet, row_number)
        if not text:
            continue
        is_heading = row_number in SECTION_ROWS
        add_paragraph(
            body,
            text,
            bold=is_heading,
            align="center" if is_heading else "both",
            size=16,
            before=60 if is_heading else 0,
            after=20 if is_heading else 0,
            keep_next=is_heading,
            page_break_before=row_number in PAGE_BREAK_ROWS,
        )

    add_paragraph(
        body,
        "9. ПОДПИСИ СТОРОН",
        bold=True,
        align="center",
        size=16,
        before=80,
        after=80,
        keep_next=True,
    )
    add_signature_table(body)

    if attachment_worksheet is not None:
        append_common_attachment(body, attachment_worksheet)

    section = element(body, "sectPr")
    element(section, "footerReference", **{q(R, "id"): "rId1"})
    element(section, "pgSz", w="11906", h="16838")
    element(section, "pgMar", top="720", right="432", bottom="720", left="432", header="360", footer="360", gutter="0")
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def footer_xml() -> bytes:
    footer = ET.Element(q(W, "ftr"))
    paragraph = element(footer, "p")
    properties = element(paragraph, "pPr")
    element(properties, "jc", val="center")
    run = element(paragraph, "r")
    element(run, "fldChar", fldCharType="begin")
    instruction = element(run, "instrText")
    instruction.set(q(XML, "space"), "preserve")
    instruction.text = " PAGE "
    run = element(paragraph, "r")
    element(run, "fldChar", fldCharType="end")
    return ET.tostring(footer, encoding="utf-8", xml_declaration=True)


CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

ROOT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

DOCUMENT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>"""

STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman"/><w:sz w:val="16"/><w:szCs w:val="16"/><w:lang w:val="ru-RU"/></w:rPr></w:rPrDefault>
    <w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="200" w:lineRule="auto"/></w:pPr></w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Обычный"/><w:qFormat/></w:style>
</w:styles>"""


def core_properties() -> str:
    timestamp = datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    return f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>Шаблон договора купли-продажи мебели</dc:title>
  <dc:creator>Промебель CRM</dc:creator>
  <dc:description>Создан из листа «Договор» файла «Копия HSSL 2109.xlsx»</dc:description>
  <dcterms:created xsi:type="dcterms:W3CDTF">{timestamp}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">{timestamp}</dcterms:modified>
</cp:coreProperties>"""

APP_PROPERTIES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Промебель CRM</Application><AppVersion>1.0</AppVersion>
</Properties>"""


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: generate-furniture-contract-docx.py SOURCE.xlsx OUTPUT.docx")
    source = Path(sys.argv[1]).resolve()
    output = Path(sys.argv[2]).resolve()
    workbook = load_workbook(source, data_only=False, read_only=False)
    worksheet = workbook["Договор"]
    attachment = workbook["ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ "]
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", CONTENT_TYPES)
        archive.writestr("_rels/.rels", ROOT_RELS)
        archive.writestr("word/document.xml", document_xml(worksheet, attachment))
        archive.writestr("word/styles.xml", STYLES)
        archive.writestr("word/footer1.xml", footer_xml())
        archive.writestr("word/_rels/document.xml.rels", DOCUMENT_RELS)
        archive.writestr("docProps/core.xml", core_properties())
        archive.writestr("docProps/app.xml", APP_PROPERTIES)
    print(output)


if __name__ == "__main__":
    main()
