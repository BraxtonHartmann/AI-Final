from pathlib import Path
import json, html
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_LEFT
ROOT = Path(__file__).resolve().parents[1]
pages = json.loads((ROOT/'reports/reflection_content.json').read_text())
out = ROOT/'output/pdf/Below_the_Surface_Reflection_Draft.pdf'
styles = {
 'title': ParagraphStyle('title', fontName='Helvetica-Bold', fontSize=21, leading=25, textColor=HexColor('#143c46'), spaceAfter=9),
 'sub': ParagraphStyle('sub', fontName='Helvetica', fontSize=9, leading=12, textColor=HexColor('#52636a'), spaceAfter=17),
 'head': ParagraphStyle('head', fontName='Helvetica-Bold', fontSize=11, leading=14, textColor=HexColor('#143c46'), spaceBefore=10, spaceAfter=5, keepWithNext=True),
 'body': ParagraphStyle('body', fontName='Helvetica', fontSize=10.4, leading=14.2, textColor=HexColor('#202b31'), spaceAfter=5),
}
def footer(c, doc):
 c.setStrokeColor(HexColor('#b6c5c7'));c.line(48,43,564,43)
 c.setFont('Helvetica',8);c.setFillColor(HexColor('#52636a'))
 c.drawString(48,29,'BELOW THE SURFACE  |  Reflection draft - author review required')
 c.drawRightString(564,29,f'{doc.page} / 6')
flow=[]
for i, page in enumerate(pages):
 if i: flow.append(PageBreak())
 flow += [Paragraph(html.escape(page['title']),styles['title']),Paragraph(html.escape(page['subtitle']),styles['sub'])]
 for heading,text in page['sections']:
  flow += [Paragraph(html.escape(heading),styles['head']),Paragraph(html.escape(text),styles['body'])]
SimpleDocTemplate(str(out),pagesize=(612,792),rightMargin=48,leftMargin=48,topMargin=42,bottomMargin=57,title='Below the Surface - GenAI and Agentic Process Reflection (Draft)',author='Braxton Hartmann').build(flow,onFirstPage=footer,onLaterPages=footer)
# Editable text source with the same section order, citations, and page divisions.
parts=['<!doctype html><html><head><meta charset="utf-8"><title>Below the Surface - Reflection Draft</title><style>body{font:16px/1.5 Georgia,serif;max-width:800px;margin:40px auto;color:#202b31}h1,h2{font-family:Arial,sans-serif;color:#143c46}h2{font-size:18px}section{break-after:page;margin-bottom:60px}small{color:#52636a}@media print{section{page-break-after:always}body{margin:0}}</style></head><body>']
for page in pages:
 parts += ['<section><h1>'+html.escape(page['title'])+'</h1><small>'+html.escape(page['subtitle'])+'</small>']
 for head,text in page['sections']: parts += ['<h2>'+html.escape(head)+'</h2><p>'+html.escape(text)+'</p>']
 parts+=['</section>']
parts+=['</body></html>']
(ROOT/'reports/Reflection_Draft.html').write_text('\n'.join(parts))
print(out)
