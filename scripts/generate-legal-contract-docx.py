#!/usr/bin/env python3
"""Create editable legal-entity furniture and services DOCX templates."""

from __future__ import annotations

import importlib.util
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from xml.etree import ElementTree as ET

from openpyxl import load_workbook


BASE_PATH = Path(__file__).with_name("generate-furniture-contract-docx.py")
SPEC = importlib.util.spec_from_file_location("furniture_template", BASE_PATH)
assert SPEC and SPEC.loader
base = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(base)


def row_text(sheet, row: int, replacements: dict[str, str]) -> str:
    parts: list[str] = []
    for column in range(1, sheet.max_column + 1):
        cell = sheet.cell(row, column)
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
    return re.sub(r"\s+", " ", " ".join(filter(None, parts))).strip()


def add_legal_signature_table(body: ET.Element, buyer_label: str) -> None:
    table = base.element(body, "tbl")
    properties = base.element(table, "tblPr")
    base.element(properties, "tblW", w="10800", type="dxa")
    borders = base.element(properties, "tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        base.element(borders, edge, val="nil")
    row = base.element(table, "tr")
    base.add_cell(row, [
        ("Продавец" if buyer_label == "Покупатель" else "Исполнитель", True),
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
    ])
    base.add_cell(row, [
        (buyer_label, True),
        ("{{ customer_legal_name }}", False),
        ("ИНН: {{ customer_inn }}", False),
        ("КПП: {{ customer_kpp }}", False),
        ("ОГРН: {{ customer_ogrn }}", False),
        ("БИК: {{ customer_bik }}", False),
        ("Расчётный счёт: {{ customer_settlement_account }}", False),
        ("Банк: {{ customer_bank_name }}", False),
        ("Генеральный директор: {{ customer_director_name }}", False),
        ("Подпись: ____________________  М.П.", False),
    ])


def document_xml(sheet, attachment_sheet, kind: str) -> bytes:
    document = ET.Element(base.q(base.W, "document"))
    body = base.element(document, "body")
    services = kind == "services"
    title = "ДОГОВОР ОКАЗАНИЯ УСЛУГ № {{ contract_number }}" if services else "ДОГОВОР КУПЛИ-ПРОДАЖИ № {{ contract_number }}"
    base.add_paragraph(body, title, bold=True, align="center", size=22, after=40)
    if not services:
        base.add_paragraph(body, "изделий мебели по индивидуальному заказу", bold=True, align="center", size=18, after=80)
    base.add_paragraph(body, tabbed=("г. Санкт-Петербург", "{{ contract_date }}"), size=16, after=80)
    seller_role = "Исполнитель" if services else "Продавец"
    buyer_role = "Заказчик" if services else "Покупатель"
    base.add_paragraph(
        body,
        "{{ seller_legal_name }}, именуемое в дальнейшем «%s», в лице генерального директора {{ seller_director_name }}, действующего на основании {{ seller_authority }}, и {{ customer_legal_name }}, в лице генерального директора {{ customer_director_name }}, действующего на основании Устава, именуемое в дальнейшем «%s», заключили настоящий Договор о нижеследующем:" % (seller_role, buyer_role),
        align="both", size=16, after=40,
    )

    if services:
        replacements = {
            "D14": "{{ furniture_contract_number }}",
            "B15": "{{ delivery_amount }}",
            "E17": "{{ assembly_amount }}",
            "H19": "{{ lifting_amount }}",
            "A32": "{{ total_amount }}",
        }
        start, end = 11, 130
        headings = {11, 36, 66, 109, 123}
        skip = {14, 15, 17, 19, 31, 32}
        custom = {
            14: "1.1. Исполнитель обязуется оказать услугу по доставке мебели согласно Договору купли-продажи № {{ furniture_contract_number }} от {{ contract_date }}.",
            15: "Стоимость доставки: {{ delivery_amount }} рублей, в том числе НДС (5%).",
            17: "Стоимость сборки и установки: {{ assembly_amount }} рублей, в том числе НДС (5%).",
            19: "Стоимость подъёма мебели: {{ lifting_amount }} рублей.",
            31: "1.5. Общая стоимость услуг составляет {{ total_amount }} рублей, в том числе НДС (5%).",
        }
    else:
        replacements = {"I78": "{{ production_days }}", "B110": "{{ total_amount }}"}
        start, end = 12, 271
        headings = {12, 37, 77, 108, 135, 215, 260, 267}
        skip = {109, 110, 111, 112, 113, 114}
        custom = {
            109: "4.1. Договорная стоимость Изделий мебели составляет {{ total_amount }} рублей, в том числе НДС (5%).",
            111: "4.2. Покупатель вносит предоплату в размере {{ prepayment_percent }}% — {{ prepayment }} рублей.",
            113: "4.3. Оставшаяся сумма {{ balance }} рублей оплачивается до передачи Изделий мебели Покупателю.",
        }
    for row in range(start, end):
        text = custom.get(row) or ("" if row in skip else row_text(sheet, row, replacements))
        if not text:
            continue
        heading = row in headings
        base.add_paragraph(body, text, bold=heading, align="center" if heading else "both", size=16, before=60 if heading else 0, after=20 if heading else 0, keep_next=heading)
    base.add_paragraph(body, "ПОДПИСИ И РЕКВИЗИТЫ СТОРОН", bold=True, align="center", size=16, before=80, after=80, keep_next=True)
    add_legal_signature_table(body, buyer_role)
    base.append_common_attachment(body, attachment_sheet)
    section = base.element(body, "sectPr")
    base.element(section, "footerReference", **{base.q(base.R, "id"): "rId1"})
    base.element(section, "pgSz", w="11906", h="16838")
    base.element(section, "pgMar", top="720", right="432", bottom="720", left="432", header="360", footer="360", gutter="0")
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def write_template(source: Path, output: Path, kind: str) -> None:
    sheet_name = "ЮР. услуги" if kind == "services" else "ЮР. договор"
    workbook = load_workbook(source, data_only=False, read_only=False)
    sheet = workbook[sheet_name]
    attachment = workbook["ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ "]
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", base.CONTENT_TYPES)
        archive.writestr("_rels/.rels", base.ROOT_RELS)
        archive.writestr("word/document.xml", document_xml(sheet, attachment, kind))
        archive.writestr("word/styles.xml", base.STYLES)
        archive.writestr("word/footer1.xml", base.footer_xml())
        archive.writestr("word/_rels/document.xml.rels", base.DOCUMENT_RELS)
        archive.writestr("docProps/core.xml", base.core_properties())
        archive.writestr("docProps/app.xml", base.APP_PROPERTIES)


def main() -> None:
    if len(sys.argv) != 4 or sys.argv[3] not in {"furniture", "services"}:
        raise SystemExit("Usage: generate-legal-contract-docx.py SOURCE.xlsx OUTPUT.docx furniture|services")
    write_template(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3])


if __name__ == "__main__":
    main()
