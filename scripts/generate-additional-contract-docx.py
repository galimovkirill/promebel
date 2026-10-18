#!/usr/bin/env python3
"""Create installment, mattress, and individual-services DOCX templates."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile

from openpyxl import load_workbook


BASE_PATH = Path(__file__).with_name("generate-furniture-contract-docx.py")
SPEC = importlib.util.spec_from_file_location("furniture_template", BASE_PATH)
assert SPEC and SPEC.loader
base = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(base)


def add_signature_table(body: ET.Element, seller_label: str, buyer_label: str) -> None:
    table = base.element(body, "tbl")
    properties = base.element(table, "tblPr")
    base.element(properties, "tblW", w="10800", type="dxa")
    borders = base.element(properties, "tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        base.element(borders, edge, val="nil")
    row = base.element(table, "tr")
    base.add_cell(
        row,
        [
            (seller_label, True),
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
    base.add_cell(
        row,
        [
            (buyer_label, True),
            ("ФИО: {{ customer_full_name }}", False),
            ("Паспорт: {{ customer_passport_number }}", False),
            ("Выдан: {{ customer_passport_issued_by }}", False),
            ("Телефон: {{ customer_phone_number }}", False),
            ("Электронный адрес: {{ customer_email }}", False),
            ("Адрес: {{ customer_address }}", False),
            ("Второй экземпляр договора получил(а).", False),
            ("Подпись: ____________________", False),
        ],
    )


def add_rows(
    body: ET.Element,
    sheet,
    start: int,
    end: int,
    *,
    replacements: dict[str, str] | None = None,
    custom: dict[int, str] | None = None,
    skip: set[int] | None = None,
    headings: set[int] | None = None,
    page_breaks: set[int] | None = None,
) -> None:
    replacements = replacements or {}
    custom = custom or {}
    skip = skip or set()
    headings = headings or set()
    page_breaks = page_breaks or set()
    for row in range(start, end):
        if row in skip:
            continue
        text = custom.get(row) or base.sheet_row_text(sheet, row, replacements)
        if not text:
            continue
        heading = row in headings
        base.add_paragraph(
            body,
            text,
            bold=heading,
            align="center" if heading else "both",
            size=16,
            before=60 if heading else 0,
            after=20 if heading else 0,
            keep_next=heading,
            page_break_before=row in page_breaks,
        )


def add_header(
    body: ET.Element,
    title: str,
    subtitle: str | None,
    introduction: str,
) -> None:
    base.add_paragraph(body, title, bold=True, align="center", size=22, after=40)
    if subtitle:
        base.add_paragraph(
            body,
            subtitle,
            bold=True,
            align="center",
            size=18,
            after=80,
        )
    base.add_paragraph(
        body,
        tabbed=("г. Санкт-Петербург", "{{ contract_date }}"),
        size=16,
        after=80,
    )
    base.add_paragraph(body, introduction, align="both", size=16, after=40)


def installment_document(sheet) -> bytes:
    document = ET.Element(base.q(base.W, "document"))
    body = base.element(document, "body")
    add_header(
        body,
        "ДОГОВОР КУПЛИ-ПРОДАЖИ № {{ contract_number }}",
        "изделий мебели по индивидуальному заказу с рассрочкой платежа",
        "{{ seller_legal_name }}, именуемое в дальнейшем «Продавец», в лице генерального директора {{ seller_director_name }}, действующего на основании {{ seller_authority }}, и {{ customer_full_name }}, именуемый(ая) в дальнейшем «Покупатель», заключили настоящий Договор о нижеследующем:",
    )
    custom = {
        80: "3.1. Планируемый срок передачи Изделия мебели Покупателю составляет {{ production_days }} рабочих дней.",
        111: "4.1. Договорная стоимость Изделия составляет {{ total_amount }} рублей, в том числе НДС (5%).",
        113: "Продавец предоставляет Покупателю беспроцентную рассрочку платежа на {{ installment_period }} месяцев.",
        116: "4.2. Покупатель вносит предоплату в размере {{ prepayment }} рублей.",
        118: "4.3. Сумма, предоставленная в рассрочку: {{ installment_amount }} рублей.",
        119: "Ежемесячный платёж: {{ installment_monthly_payment }} рублей.",
        122: "4.4. ГРАФИК ПЛАТЕЖЕЙ",
        123: "{{ installment_schedule }}",
    }
    add_rows(
        body,
        sheet,
        10,
        299,
        custom=custom,
        skip={110, 112, 114, 115, 117, 120, 124, 125, 126, 127, 128, 129, 130},
        headings={10, 37, 79, 110, 122, 140, 153, 234, 291},
        page_breaks={79, 153, 234},
    )
    base.add_paragraph(
        body,
        "ПОДПИСИ И РЕКВИЗИТЫ СТОРОН",
        bold=True,
        align="center",
        size=16,
        before=80,
        after=80,
        keep_next=True,
    )
    add_signature_table(body, "Продавец", "Покупатель")

    agreement_replacements = {
        "G351": "{{ base_contract_number }}",
        "H356": "{{ customer_display_name }}",
        "H358": "{{ base_contract_number }}",
        "I365": "{{ base_contract_number }}",
    }
    agreement_custom = {
        351: "Приложение № 2 к договору № {{ contract_number }} от {{ contract_date }}",
    }
    add_rows(
        body,
        sheet,
        351,
        391,
        replacements=agreement_replacements,
        custom=agreement_custom,
        skip={352},
        headings={351, 353, 360, 367, 371, 377, 379, 385},
        page_breaks={351},
    )
    base.add_paragraph(
        body,
        "ПОДПИСИ СТОРОН",
        bold=True,
        align="center",
        size=16,
        before=80,
        after=80,
        keep_next=True,
    )
    add_signature_table(body, "Поклажедатель", "Ответственный хранитель")
    add_section(body)
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def mattress_document(sheet) -> bytes:
    document = ET.Element(base.q(base.W, "document"))
    body = base.element(document, "body")
    add_header(
        body,
        "ДОГОВОР КУПЛИ-ПРОДАЖИ МАТРАСА № {{ contract_number }}",
        None,
        "{{ seller_legal_name }}, именуемое в дальнейшем «Продавец», в лице генерального директора {{ seller_director_name }}, действующего на основании {{ seller_authority }}, и {{ customer_full_name }}, именуемый(ая) в дальнейшем «Покупатель», заключили настоящий Договор о нижеследующем:",
    )
    custom = {
        8: "1.01. Продавец осуществляет продажу матраса PROmebel home collection:",
        9: "серия {{ mattress_series }}, размер {{ mattress_size }}, чехол {{ mattress_cover }}, количество {{ mattress_quantity }}, цена за единицу {{ mattress_unit_price }} рублей.",
        12: "2.1. Стоимость Изделия: {{ total_amount }} рублей, в том числе НДС (5%).",
        13: "Предоплата (залоговый платёж): {{ prepayment }} рублей.",
        14: "Доплата без учёта услуг по доставке и подъёму: {{ balance }} рублей.",
    }
    add_rows(
        body,
        sheet,
        7,
        71,
        custom=custom,
        headings={7, 11, 27, 31, 46, 54},
        page_breaks={46},
    )
    base.add_paragraph(
        body,
        "ПОДПИСИ И РЕКВИЗИТЫ СТОРОН",
        bold=True,
        align="center",
        size=16,
        before=80,
        after=80,
        keep_next=True,
    )
    add_signature_table(body, "Продавец", "Покупатель")
    add_section(body)
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def services_document(sheet) -> bytes:
    document = ET.Element(base.q(base.W, "document"))
    body = base.element(document, "body")
    add_header(
        body,
        "ДОГОВОР НА ДОСТАВКУ И УСТАНОВКУ № {{ contract_number }}",
        "изделий мебели по индивидуальному заказу",
        "{{ seller_legal_name }}, именуемое в дальнейшем «Исполнитель», в лице генерального директора {{ seller_director_name }}, действующего на основании {{ seller_authority }}, и {{ customer_full_name }}, именуемый(ая) в дальнейшем «Заказчик», заключили настоящий Договор о нижеследующем:",
    )
    custom = {
        12: "1.1. Исполнитель обязуется оказать услугу по доставке мебели согласно заказу № {{ furniture_contract_number }} от {{ contract_date }}.",
        14: "Стоимость доставки: {{ delivery_amount }} рублей, в том числе НДС (5%).",
        16: "1.2. Стоимость сборки и установки: {{ assembly_amount }} рублей, в том числе НДС (5%).",
        18: "1.3. Стоимость подъёма мебели: {{ lifting_amount }} рублей.",
        20: "Договорная стоимость подъёма на {{ floor }} этаж указана выше.",
        28: "1.5. Общая стоимость услуг по доставке, сборке, установке и подъёму мебели составляет:",
        29: "{{ total_amount }} рублей, в том числе НДС (5%).",
    }
    add_rows(
        body,
        sheet,
        11,
        123,
        custom=custom,
        skip={13},
        headings={11, 34, 61, 102, 116},
        page_breaks={61, 102},
    )
    base.add_paragraph(
        body,
        "ПОДПИСИ И РЕКВИЗИТЫ СТОРОН",
        bold=True,
        align="center",
        size=16,
        before=80,
        after=80,
        keep_next=True,
    )
    add_signature_table(body, "Исполнитель", "Заказчик")
    add_section(body)
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def mandatory_document(sheet) -> bytes:
    document = ET.Element(base.q(base.W, "document"))
    body = base.element(document, "body")
    base.append_common_attachment(body, sheet)
    add_section(body)
    return ET.tostring(document, encoding="utf-8", xml_declaration=True)


def add_section(body: ET.Element) -> None:
    section = base.element(body, "sectPr")
    base.element(
        section,
        "footerReference",
        **{base.q(base.R, "id"): "rId1"},
    )
    base.element(section, "pgSz", w="11906", h="16838")
    base.element(
        section,
        "pgMar",
        top="720",
        right="432",
        bottom="720",
        left="432",
        header="360",
        footer="360",
        gutter="0",
    )


def write_template(source: Path, output: Path, kind: str) -> None:
    workbook = load_workbook(source, data_only=False, read_only=False)
    builders = {
        "installment": ("РАССРОЧКА", installment_document),
        "mattress": ("Матрас", mattress_document),
        "services": ("Услуги", services_document),
        "mandatory": ("ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ ", mandatory_document),
    }
    sheet_name, builder = builders[kind]
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", base.CONTENT_TYPES)
        archive.writestr("_rels/.rels", base.ROOT_RELS)
        archive.writestr(
            "word/document.xml",
            builder(workbook[sheet_name]),
        )
        archive.writestr("word/styles.xml", base.STYLES)
        archive.writestr("word/footer1.xml", base.footer_xml())
        archive.writestr("word/_rels/document.xml.rels", base.DOCUMENT_RELS)
        archive.writestr("docProps/core.xml", base.core_properties())
        archive.writestr("docProps/app.xml", base.APP_PROPERTIES)


def main() -> None:
    if len(sys.argv) != 4 or sys.argv[3] not in {
        "installment",
        "mattress",
        "services",
        "mandatory",
    }:
        raise SystemExit(
            "Usage: generate-additional-contract-docx.py SOURCE.xlsx OUTPUT.docx installment|mattress|services|mandatory"
        )
    write_template(
        Path(sys.argv[1]).resolve(),
        Path(sys.argv[2]).resolve(),
        sys.argv[3],
    )


if __name__ == "__main__":
    main()
