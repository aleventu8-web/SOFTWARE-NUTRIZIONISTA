# Genera test/fixtures/dieta-blocchi.pdf: una dieta impaginata come quelle fatte con il foglio Google «DIETA» (persona inventata: «Rossi Mario»).
# Titoli grandi per le sezioni, medi per i pasti, opzioni in grassetto, grammi allineati a destra prima del nome, nomi lunghi che vanno a capo.
# uso: python3 -I test/fixtures/dieta-blocchi.py   (serve reportlab)
import os
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter

D = os.path.dirname(os.path.abspath(__file__))
c = canvas.Canvas(os.path.join(D, 'dieta-blocchi.pdf'), pagesize=letter)
c.setTitle('DIETA - Rossi Mario')
L, N, Q = 52, 121, 116  # margine, colonna dei nomi, fine della colonna dei grammi
y = 725

def nl(h=16.3):
    global y
    y -= h

def page():
    global y
    c.showPage()
    y = 725

def text(t, size=10.6, bold=False, x=L):
    c.setFont('Helvetica-Bold' if bold else 'Helvetica', size)
    c.drawString(x, y, t)
    nl(size * 1.55 if size > 12 else 16.3)

def h1(t):
    nl(8); text(t, 19.5, True); nl(6)

def h2(t):
    nl(6); text(t, 14.2, True)

def food(q, name, more=None):
    c.setFont('Helvetica', 10.6)
    if q:
        c.drawRightString(Q, y, q)
    c.drawString(N, y, name)
    nl()
    if more:
        c.drawString(N, y, more)
        nl()

def gap():
    nl(14)

c.setFont('Helvetica', 11.5)
c.drawCentredString(306, y, 'Rossi Mario'); nl(18)
c.drawCentredString(306, y, '01/12/2026'); nl(40)
text('Piano alimentare personalizzato', 24.8, True)
text('Linee guida generali', 20.4, True)
text('Puoi aggiungere spezie ed erbe aromatiche a piacere ai tuoi pasti.')
text('Il peso si riferisce sempre all\'alimento crudo.')
gap()
text('LEGENDA:', 13.3, True)
c.setFont('Helvetica', 10.6)
c.drawString(L, y, '10 g marmellata = 1 cucchiaio'); c.drawString(255, y, '150 g frutta = 1 porzione'); nl()
c.drawString(L, y, '50 g pane = 1 panino piccolo'); c.drawString(255, y, '10 ml olio = 1 cucchiaio'); nl()
page()

h1('COLAZIONE')
text('Scegli tra le seguenti opzioni in base al tuo gusto personale:')
gap()
text('Colazione dolce', bold=True)
food('1', 'Porzione di frutta')
food('200 g', 'Latte proteico')
food('40 g', "Fiocchi d'avena o altri cereali (con <10% di zuccheri) es. cornflakes")
food('15 g', 'Frutta secca o crema di frutta secca 100% (es. burro di arachidi, crema di', 'pistacchio, crema di nocciola)')
gap()
text('Uova e pane', bold=True)
food('2', 'Uova intere')
food('60 g', 'Pane (meglio se integrale)')
food('', 'Bevanda: tè o infuso')
gap()
text('Yogurt', bold=True)
food('170 g', 'Yogurt greco 0%')
food('10 g', 'Miele')
food('', 'oppure 10 g di cioccolato fondente >75%')
page()

h1('SPUNTINI (MATTINA & POMERIGGIO)')
text('Puoi anche invertire gli spuntini, mangiando a metà mattina lo spuntino del')
text('pomeriggio e viceversa.')
gap()
h2('Spuntino mattina')
food('25 g', 'Marmellata')
food('50 g', 'Pane bianco')
food('200 g', 'Kombucha allo zenzero')
gap()
h2('Spuntino pomeriggio')
text('Scegli tra le seguenti opzioni in base al tuo gusto personale:')
gap()
text('Yogurt & Cereali', bold=True)
food('150 g', 'Yogurt greco 0%')
food('30 g', 'Cornflakes o riso soffiato')
gap()
text('Shake di proteine', bold=True)
food('30 g', 'Proteine in polvere concentrate')
food('', 'Acqua')
page()

h1('PASTI PRINCIPALI (PRANZO E CENA)')
h2('Pranzo')
text('Puoi ridurre leggermente una fonte per aggiungerne un\'altra dello stesso gruppo: ad')
text('esempio 3/4 di pasta + 1/4 di pane.')
gap()
text('Carboidrati (scegli una delle seguenti opzioni):')
gap()
food('80 g', 'Riso, pasta, cous cous, farro, orzo, quinoa')
food('110 g', 'Pane (meglio se integrale)')
food('300 g', 'Legumi cotti (ceci, fagioli, lenticchie, piselli)')
food('', 'Se prepari i legumi, usane metà e abbina mezza porzione di un\'altra')
food('', 'fonte di carboidrati. Esempio: 150g di legumi cotti e 40g di pasta.')
gap()
text('Condimento:')
food('20 g', 'Olio EVO')
gap()
text('Proteine (scegli una delle seguenti opzioni):')
food('180 g', 'Pesce magro (vedi tabella)')
food('120 g', 'Carne magra (vedi tabella)')
food('150 g', 'Formaggi magri proteici (fiocchi di latte light, quark magro, ricotta', 'vaccina light)')
h2('Cena')
text('Proteine (scegli una delle seguenti opzioni):')
food('200 g', 'Pesce magro (vedi tabella)')
food('2', 'Uova intere')
gap()
food('1', 'Porzione di frutta')
food('80 g', 'Pizza margherita surgelata')
page()

h1('I giorni in cui ti alleni')
h2('PERI-ALLENAMENTO')
text("è possibile inserire una delle seguenti fonti di carboidrati tra 1 ora prima e 1 ora dopo")
text("l'allenamento")
gap()
food('300 g', 'Succo di frutta')
food('30 g', 'Maltodestrine')
gap()
h2('NOTE:')
text('Vicino all\'allenamento prediligi fonti proteiche magre.')
text('Bevi almeno 2 litri di acqua al giorno.')
c.save()
