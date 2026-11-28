# Genera i file di prova per l'importazione di diete e schede da Word ed Excel (persone inventate: «Rossi Mario»).
# uso: python3 -I test/fixtures/genera.py   (servono python-docx e openpyxl)
import os
import subprocess
import tempfile
import shutil
from docx import Document
from openpyxl import Workbook
from openpyxl.styles import Font

D = os.path.dirname(os.path.abspath(__file__))

# 1. dieta in Word «a righe»: titoli dei pasti, alternative con «oppure», quantità prima o dopo
d = Document()
d.add_heading('Piano alimentare', 1)
d.add_paragraph('Paziente: Rossi Mario    Data: 01/12/2026')
d.add_heading('Indicazioni generali', 2)
d.add_paragraph('Bevi almeno 2 litri di acqua al giorno.', style='List Bullet')
d.add_paragraph('I pesi si intendono a crudo e al netto degli scarti.', style='List Bullet')
d.add_heading('COLAZIONE', 2)
d.add_paragraph('Latte parzialmente scremato 200 ml')
d.add_paragraph('Fette biscottate integrali n. 4')
d.add_paragraph('Marmellata 2 cucchiaini')
p = d.add_paragraph()
p.add_run('oppure').bold = True
d.add_paragraph('Yogurt greco 0% 150 g + frutti di bosco 100 g')
d.add_paragraph("Fiocchi d'avena 30 g")
d.add_heading('Spuntino di metà mattina', 2)
d.add_paragraph('1 frutto medio (150 g)')
d.add_heading('PRANZO', 2)
d.add_paragraph('Pasta integrale 80 g oppure riso basmati 70 g')
d.add_paragraph('Petto di pollo 120 g')
d.add_paragraph('Verdure di stagione a piacere')
d.add_paragraph("Olio extravergine d'oliva 1 cucchiaio")
d.add_heading('Merenda', 2)
d.add_paragraph('gr. 20 di mandorle')
d.add_heading('CENA', 2)
d.add_paragraph('Salmone 150 g')
d.add_paragraph('Pane integrale 60 g')
d.add_paragraph('Verdure cotte 200 g')
d.add_paragraph('Olio EVO 10 g')
d.add_heading('Note', 2)
d.add_paragraph('Puoi sostituire il salmone con altro pesce, una volta a settimana.')
d.save(os.path.join(D, 'dieta-righe.docx'))

# 2. dieta in Word «a tabella»: Pasto | Alimento | Quantità
d = Document()
d.add_paragraph('Schema alimentare di Rossi Mario')
t = d.add_table(rows=1, cols=3)
for c, h in zip(t.rows[0].cells, ['Pasto', 'Alimento', 'Quantità']):
    c.text = h
rows = [
    ('Colazione', 'Yogurt bianco magro', '125 g'),
    ('', 'Muesli', '30 g'),
    ('Pranzo', 'Riso', '80 g'),
    ('', 'Tonno al naturale', '1 scatoletta'),
    ('', 'Zucchine', '200 g'),
    ('', 'Olio EVO', '10 g'),
    ('Cena', 'Uova', '2'),
    ('', 'Patate', '200 g'),
    ('', 'Insalata', 'a piacere'),
]
for r in rows:
    cells = t.add_row().cells
    for c, v in zip(cells, r):
        c.text = v
d.save(os.path.join(D, 'dieta-tabella.docx'))

# 3. dieta in Excel «elenco»: Pasto | Alimento | g | kcal (le kcal non si leggono)
wb = Workbook()
ws = wb.active
ws.title = 'Dieta'
ws.append(['DIETA - ROSSI MARIO - 2026 12'])
ws.append([])
ws.append(['Pasto', 'Alimento', 'g', 'kcal'])
for r in [
    ('Colazione', 'Latte scremato', 200, 70),
    (None, "Fiocchi d'avena", 40, 150),
    ('Spuntino', 'Frutta', 150, 75),
    ('Pranzo', 'Pasta di semola', 80, 285),
    (None, 'Ceci cotti', 150, 180),
    (None, 'Olio EVO', 10, 90),
    ('Cena', 'Merluzzo', 200, 160),
    (None, 'Pane integrale', 50, 120),
    (None, 'Verdure', 200, 40),
]:
    ws.append(list(r))
ws['A1'].font = Font(bold=True)
wb.save(os.path.join(D, 'dieta-elenco.xlsx'))

# 4. dieta in Excel «settimana»: giorni in colonna, pasti in riga, più alimenti nella stessa cella
wb = Workbook()
ws = wb.active
ws.title = 'Settimana'
days = ['Lunedì', 'Martedì', 'Mercoledì']
ws.append([''] + days)
ws.append(['Colazione', 'Latte scremato 200 ml\nFette biscottate 30 g', 'Yogurt greco 150 g\nFrutta 150 g', 'Latte scremato 200 ml\nFette biscottate 30 g'])
ws.append(['Pranzo', 'Pasta 80 g\nOlio EVO 10 g', 'Riso 80 g\nOlio EVO 10 g', 'Pasta 80 g\nOlio EVO 10 g'])
ws.append(['Cena', 'Petto di pollo 150 g\nVerdure 200 g', 'Merluzzo 200 g\nVerdure 200 g', 'Uova 2\nVerdure 200 g'])
wb.save(os.path.join(D, 'dieta-settimana.xlsx'))

# 4b. dieta in Excel come i fogli-protocollo: pasto in maiuscolo, titoli delle opzioni, grammi senza unità, colonne kcal/P/G/C
wb = Workbook()
ws = wb.active
ws.title = 'MED 1300'
for r in [
    ('COLAZIONE', None, 'kcal', 'P', 'G', 'C'),
    ('Yogurt con frutta',),
    ('Yogurt greco 0%', 150, 85.5, 15, 0, 6),
    ('Frutta', '1 porzione', 75, 1, 0, 18),
    ('Frutta secca', 10, 60, 2, 5, 1),
    ('Colazione con latte',),
    ('Latte scremato', 200, 70, 7, 0, 10),
    ("Fiocchi d'avena", 30, 110, 4, 2, 18),
    (),
    ('PRANZO',),
    ('Riso', 80, 280, 6, 1, 62),
    ('Petto di pollo', 150, 165, 34, 2, 0),
    ('Olio EVO', 10, 90, 0, 10, 0),
    ('Verdure', 200, 40, 2, 0, 6),
]:
    ws.append(list(r))
ws.column_dimensions['A'].width = 30
wb.save(os.path.join(D, 'dieta-fogli.xlsx'))

# 5. scheda in Excel come quelle di Alessio: due fogli (Parte 1, Parte 2), giorni A/B, colonne Esercizio/Serie/Ripetizioni/Peso/Pausa/Appunto
wb = Workbook()
ws = wb.active
ws.title = 'Parte 1'
ws.append(['SCHEDA DI ALLENAMENTO - ROSSI MARIO'])
ws.append([])
ws.append(['GIORNO A'])
ws.append(['Esercizio', 'Serie', 'Ripetizioni', 'Peso', 'Pausa', 'Appunto'])
for r in [
    ('Squat con bilanciere', 4, '6-8', '60 kg', "2'", 'Scendi sotto il parallelo'),
    ('Panca piana con bilanciere', 4, 8, '50 kg', "2'", ''),
    ('Lat machine', 3, 10, '', "90''", ''),
    ('Plank', 3, "30''", '', "60''", ''),
]:
    ws.append(list(r))
ws.append([])
ws.append(['GIORNO B'])
ws.append(['Esercizio', 'Serie', 'Ripetizioni', 'Peso', 'Pausa', 'Appunto'])
for r in [
    ('Stacco rumeno con bilanciere', 3, 10, '', "2'", ''),
    ('Shoulder press con manubri', 3, '10-12', '', "90''", ''),
    ('Curl con manubri', 3, 12, '', "60''", ''),
    ('Slanci ai cavi', 3, 15, '', "60''", 'Per gamba'),
]:
    ws.append(list(r))
ws2 = wb.create_sheet('Parte 2')
ws2.append(['GIORNO A'])
ws2.append(['Esercizio', 'Serie', 'Ripetizioni', 'Peso', 'Pausa', 'Appunto'])
ws2.append(['Leg press', 4, 12, '', "2'", ''])
for w in (ws, ws2):
    w.column_dimensions['A'].width = 32
    for c in 'BCDE':
        w.column_dimensions[c].width = 12
    w.column_dimensions['F'].width = 28
    w.sheet_properties.pageSetUpPr.fitToPage = True
    w.page_setup.fitToWidth = 1
    w.page_setup.fitToHeight = 0
wb.save(os.path.join(D, 'scheda-fogli.xlsx'))

# 6. scheda in Word a righe: «4x8 rec 2'», superserie A1/A2, tempo in secondi
d = Document()
d.add_heading('Programma di allenamento', 1)
d.add_paragraph('Riscaldamento: 10 minuti di cyclette prima di ogni seduta.')
d.add_heading('Giorno 1 - Upper', 2)
d.add_paragraph("Panca piana 4x8 rec 2'")
d.add_paragraph("Rematore con manubrio 3 serie da 10 ripetizioni, recupero 90 secondi")
d.add_paragraph("A1) Curl con bilanciere 3x12")
d.add_paragraph("A2) French press 3x12 rec 90''")
d.add_heading('Giorno 2 - Lower', 2)
d.add_paragraph("Squat 4 x 6-8 rec. 3' RIR 2")
d.add_paragraph("Affondi con manubri 3x10 per gamba rec 90\"")
d.add_paragraph("Plank 3x30'' rec 60''")
d.add_paragraph("Esercizio inventato della palestra 3x10")
d.save(os.path.join(D, 'scheda-righe.docx'))
# 7. PDF: gli stessi file salvati in PDF con LibreOffice (come «Salva come PDF» di Word ed Excel)
tmp = tempfile.mkdtemp()
src = ['dieta-righe.docx', 'dieta-tabella.docx', 'dieta-fogli.xlsx', 'scheda-righe.docx', 'scheda-fogli.xlsx']
subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', tmp] + [os.path.join(D, f) for f in src], check=True, capture_output=True)
for f in src:
    shutil.copy(os.path.join(tmp, f.rsplit('.', 1)[0] + '.pdf'), D)
shutil.rmtree(tmp)
# lo stesso PDF con i «flussi di oggetti» (come li salva Word): serve qpdf
if shutil.which('qpdf'):
    subprocess.run(['qpdf', '--object-streams=generate', os.path.join(D, 'dieta-righe.pdf'), os.path.join(D, 'dieta-righe-compresso.pdf')], check=True)
# dieta-programma.pdf è un PDF del piano fatto dal programma stesso («Solo a occhio», Dott. Prova): copiato da test/out/occhio-piano.pdf
print('ok')
