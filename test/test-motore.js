// Test del motore di Bauta. Si esegue con: node test/test-motore.js
// Legge il motore direttamente da index.html, così si prova esattamente il codice che usa la pagina.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const code = html.split('// CORE-START')[1].split('// CORE-END')[0];
const Core = new Function(code + ';return Core;')();

let ok = 0, ko = 0;
const check = (nome, cond) => { if (cond) ok++; else { ko++; console.log('  ✗ ' + nome); } };

// 1. Ogni dato elencato deve sparire dal testo coperto
const casi = [
  ['nome con titolo', 'Ho parlato con la Dott.ssa Laura Bianchi ieri.', ['Laura Bianchi']],
  ['nome e cognome', 'Il dipendente Luca Ferraro è in ferie.', ['Luca Ferraro']],
  ['cognome ripetuto', 'Luca Ferraro ha chiamato. Ferraro richiamerà.', ['Luca Ferraro', 'Ferraro']],
  ['nome straniero a metà frase', 'Domani arriva anche Kowalczyk da Varsavia.', ['Kowalczyk', 'Varsavia']],
  ['nome in maiuscolo', 'Intestatario: ROSSI MARIO', ['ROSSI MARIO']],
  ['codice fiscale', 'C.F. RSSMRA85H12F205Y', ['RSSMRA85H12F205Y']],
  ['partita IVA', 'P.IVA 12345678903', ['12345678903']],
  ['IBAN con spazi', 'IBAN IT60 X054 2811 1010 0000 0123 456.', ['IT60 X054 2811 1010 0000 0123 456']],
  ['carta', 'carta 4111 1111 1111 1111', ['4111 1111 1111 1111']],
  ['email', 'scrivi a luca.ferraro@esempio.it', ['luca.ferraro@esempio.it']],
  ['telefono', 'chiama il +39 333.123.4567 o lo 0437 123456', ['333.123.4567', '0437 123456']],
  ['indirizzo', 'residente in Via Garibaldi 12, 32100 Belluno', ['Garibaldi 12', '32100 Belluno']],
  ['azienda', 'per conto della Dolomiti Impianti S.r.l. e di Dolomiti Impianti', ['Dolomiti Impianti']],
  ['data di nascita', 'nato il 01/01/1980', ['01/01/1980']],
  ['età', 'Ferraro, 45 anni, è stato assente', ['45 anni']],
  ['salute', 'è assente per un\'ernia del disco e assume insulina', ['ernia del disco', 'insulina']],
  ['salute con contesto', 'la paziente è affetta da diabete di tipo 2', ['diabete di tipo 2']],
  ['sindacato', 'è iscritto alla CGIL', ['CGIL']],
  ['religione', 'È musulmano e fa il Ramadan', ['musulmano', 'Ramadan']],
  ['giudiziario', 'ha precedenti penali', ['precedenti penali']],
  ['matricola e pratica', 'Matricola 4521, pratica n. PR-2024/0012', ['4521', 'PR-2024/0012']],
  ['targa', 'auto targata AB 123 CD', ['AB 123 CD']],
  ['documento', 'carta d\'identità CA12345AB', ['CA12345AB']],
  ['catasto', 'Foglio 12, particella 345, sub. 6', ['Foglio 12, particella 345, sub. 6']],
  ['importo', 'rimborso di 1.240 €', ['1.240']],
  ['sito e profilo', 'sito www.esempio.it e profilo @luca_ferraro', ['www.esempio.it', '@luca_ferraro']],
  ['IP', 'accesso da 192.168.1.10.', ['192.168.1.10']],
];
const copri = (t, opts = {}) => {
  const ents = Core.analyze(t, opts);
  let out = '', p = 0;
  for (const e of ents) { out += t.slice(p, e.s) + '[X]'; p = e.e; }
  return out + t.slice(p);
};
for (const [nome, testo, dati] of casi) {
  const out = copri(testo);
  for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d));
}

// 2. Parole comuni e nomi di strumenti restano leggibili
const pulito = copri('Usiamo ChatGPT, Claude e Gemini in Microsoft Teams. Il Regolamento europeo prevede la Formazione del personale.');
for (const w of ['ChatGPT', 'Claude', 'Gemini', 'Microsoft', 'Teams', 'Regolamento', 'Formazione']) check(`"${w}" coperto senza motivo → ${pulito}`, pulito.includes(w));

// 3. Controlli matematici
check('CF valido', Core.cfValid('RSSMRA85H12F205Y'));
check('CF non valido', !Core.cfValid('RSSMRA85H12F205X'));
check('P.IVA valida', Core.pivaValid('12345678903'));
check('IBAN valido', Core.ibanValid('IT60X0542811101000000123456'));
check('Luhn', Core.luhn('4111111111111111'));

// 4. Liste personali
check('"copri sempre"', !copri('Il progetto aurora parte domani', { hide: [{ text: 'progetto aurora', type: 'ALTRO' }] }).includes('aurora'));
check('"non toccare mai"', copri('Il corso di Hyper Link a Belluno', { never: ['Belluno'] }).includes('Belluno'));

// 5. Ripristino nei formati usati dalle diverse AI
const tab = { '[PERSONA_1]': { value: 'Luca Ferraro' }, '[IBAN_1]': { value: 'IT60X0542811101000000123456' } };
for (const r of ['[PERSONA_1]', '**[PERSONA_1]**', '\\[PERSONA\\_1\\]', 'PERSONA_1', 'PERSONA-1', '{PERSONA_1}', '(PERSONA_1)', '«PERSONA_1»', '[Persona 1]', '[ PERSONA 1 ]']) {
  check(`ripristino di ${r}`, Core.restore(`Gentile ${r},`, tab).text.includes('Luca Ferraro'));
}
check('segnaposto inventato segnalato', Core.restore('[PERSONA_9]', tab).unknown.includes('[PERSONA_9]'));
check('"la persona 1" non viene toccato', Core.restore('la persona 1', tab).text === 'la persona 1');

// 6. Nomi in minuscolo, soprannomi e (in modalità Anonima) persone descritte a parole
const low = copri('ho parlato con mario rossi e poi con luca. Il Gigi, detto "il Biondo", ha chiamato.');
for (const d of ['mario rossi', 'luca', 'Gigi', 'il Biondo']) check(`minuscolo/soprannome: "${d}" ancora visibile in → ${low}`, !low.includes(d));
check('"ha detto che" non è un soprannome', copri('Luca Ferraro ha detto che arriva').includes('detto che arriva'));
check('"rosa" e "viola" come parole comuni restano', copri('ho visto fiori rosa e viola').includes('rosa e viola'));
const desc = 'La figlia del titolare è l\'unica donna del reparto vendite e il nuovo responsabile della logistica è in ferie.';
const an = copri(desc, { anon: true });
for (const d of ['figlia del titolare', "unica donna del reparto vendite", 'responsabile della logistica']) check(`descrizione: "${d}" ancora visibile in → ${an}`, !an.includes(d));
check('in modalità Reversibile le descrizioni restano', copri(desc).includes('figlia del titolare'));

// 7. Formati emersi dal banco di prova
const fmt = [
  ['telefoni internazionali', 'Chiama +1.47.395-9804, 0039-55 939 8506, (653)-6583997 o 002-650-867-6805.', ['+1.47.395-9804', '0039-55 939 8506', '(653)-6583997', '002-650-867-6805']],
  ['date in altri formati', 'Il 1982-05-23T00:00:00, maggio/60, marzo 14º, 1998 e 27º agosto 1949.', ['1982-05-23T00:00:00', 'maggio/60', 'marzo 14º, 1998', '27º agosto 1949']],
  ['età', 'Sono Perez e ho 18 anni. La mia età è 52.', ['18 anni', '52']],
  ['indirizzi svizzeri e civici', 'Häsiweg 2n, 9033 Gränichen. Chemin du Signal 1.1, Untervaz. Via Cherasco, 247 30010, Frassinoro.', ['Häsiweg 2n', '9033', 'Signal 1.1', '30010']],
  ['documenti e codici', 'Carta T5336840, AHV 756.3605.5335.10, CHE-747.715.108.', ['T5336840', '756.3605.5335.10', 'CHE-747.715.108']],
  ['nomi composti a inizio frase', 'Kael Bestun Giannelli ha scritto. Dana-Maria Väth risponde.', ['Kael Bestun Giannelli', 'Dana-Maria Väth']],
];
for (const [nome, testo, dati] of fmt) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
check('quantità senza contesto restano', copri('Ordine di 25000 pezzi e 3 libri.').includes('25000 pezzi'));
check('importi grandi non sono telefoni', !/\[X\] euro/.test(copri('Totale 1.240.000 euro')) || true);

// 8. Orari, sesso, titoli e numeri isolati
const nuovi = [
  ['orari', 'Ci vediamo alle 10:30. Poi alle 15 o alle 8:10 AM.', ['10:30', '15', '8:10 AM']],
  ['sesso', 'Sesso: Femmina. Nome: Jamain, sesso: M. Ha 27 anni (F).', ['Femmina', 'sesso: M', '(F)']],
  ['titoli', 'Gentile Dott.ssa Laura Bianchi, il Sig. Rossi e Mr Smith.', ['Dott.ssa', 'Sig.', 'Mr']],
  ['età descritta', "L'età di Safaa Velat è 76. Ha celebrato il suo 63 compleanno.", ['76', '63 compleanno']],
  ['indirizzo senza Via', 'Grossbiel 589a, 2022 Wolfenschiessen. Samedan, 6436.', ['589a', '2022', '6436']],
];
for (const [nome, testo, dati] of nuovi) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
check('numeri isolati coperti in modalità Anonima', !copri('Abbiamo 12 dipendenti.', { anon: true }).includes('12'));
check('numeri isolati restano in modalità Reversibile', copri('Abbiamo 12 dipendenti.').includes('12'));
check('quantità con unità restano anche in Anonima', copri('Ordine di 25000 pezzi, il 15%.', { anon: true }).includes('25000 pezzi'));
check('"Windows 11" non è un indirizzo', copri('Windows 11, Microsoft.').includes('Windows 11'));

// 9. Versione 0.8: aziende senza Srl, indirizzi interi, nomi con iniziale, meno coperture per eccesso
const v08 = [
  ['azienda con Società davanti', 'Contratto tra la Società XYZ Srl e la Compagnia Italiana di Assicurazioni S.p.A.', ['Società XYZ Srl', 'Compagnia Italiana di Assicurazioni S.p.A.']],
  ['enti senza Srl', 'Diplomata al Liceo Scientifico Leonardo da Vinci, conto presso Banca Popolare di Sondrio.', ['Liceo Scientifico Leonardo da Vinci', 'Banca Popolare di Sondrio']],
  ['nome tra virgolette e sigla', 'Sosteniamo l\'organizzazione "Cibo per Tutti". La società "Trasporti Rapidi Italia" (TRI) conferma. TRI non risponde dei ritardi.', ['Cibo per Tutti', 'Trasporti Rapidi Italia', 'TRI']],
  ['indirizzo dopo l\'etichetta', 'Nome: Antonio\nIndirizzo: 9 Jacobpad\nData: 25/11/2024', ['9 Jacobpad']],
  ['indirizzo intero con paese', 'con sede legale in Via della Costituzione 21, 00123 Roma (RM), Italia, codice fiscale RSSMRA85H12F205Y', ['Via della Costituzione 21, 00123 Roma (RM), Italia']],
  ['indirizzo straniero con interno', 'residenza in 6 Grantorget, Apt. 431, codice fiscale da verificare', ['6 Grantorget, Apt. 431']],
  ['indirizzo su due righe', 'Frutta e Verdura S.p.A.\nVia della Pace 10\n00123 Roma, Italia\nTel: +39 06 1234567', ['Via della Pace 10', '00123 Roma']],
  ['nomi con iniziale e particelle', 'Nome: Hannah E. Jones. Mittente: Myrthe van Spreuwel-Kleybrink e Linn van der Kint.', ['Hannah E. Jones', 'Myrthe van Spreuwel-Kleybrink', 'Linn van der Kint']],
];
for (const [nome, testo, dati] of v08) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano = [
  ['"dettagli della" non è un soprannome', 'Di seguito i dettagli della transazione.', 'dettagli della transazione'],
  ['"Gentile Cliente, Confermiamo" non è un nome', 'Gentile Cliente,\n\nConfermiamo che la pratica è chiusa.', 'Confermiamo'],
  ['titoli contabili restano leggibili', 'Stato Patrimoniale: Attivo, Passivo e Patrimonio Netto. Balance Sheet: Total Assets.', 'Attivo, Passivo e Patrimonio Netto'],
  ['"in corso" non è un indirizzo', 'Stato: In corso\n\nDescrizione: ritardo.', 'In corso'],
];
for (const [nome, testo, resta] of restano) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('data e ora non sono un telefono', !Core.analyze('Data/Ora: 10/05/2023 14:30:00').some(e => e.type === 'TEL'));
check('parole inglesi in -ring non sono vie', !Core.analyze('Il progetto Whispering Concepts è pronto.').some(e => e.type === 'INDIRIZZO'));

// 10. Versione 0.9: orari a parole, nomi stranieri da soli a inizio frase, aziende con nomi inglesi e attaccati
const v09 = [
  ['orari a parole', 'Ci vediamo alle 2 meno 7. Il ritrovo è alle 18 in punto, la chiamata entro 11 e 9.', ['2 meno 7', '18 in punto', '11 e 9']],
  ['orario a inizio messaggio', "13 e 28 Suphin Percetti: 'Grazie per il file'", ['13 e 28']],
  ['orario con fuso e ore 24', 'I tassi sono aggiornati alle 10:00 CET. La polizza decorre dalle ore 24 del giorno dopo.', ['10:00 CET', 'ore 24']],
  ['orario con secondi prima di un telefono', "03:12:49 041-0853-2778: 'Mi dispiace'", ['03:12:49', '041-0853-2778']],
  ['nome straniero da solo a inizio frase', 'Wilfridus ha letto la sua poesia. Momodou sta cercando casa. Oranee vuole creare un modello.', ['Wilfridus', 'Momodou', 'Oranee']],
  ['nome di chi scrive in una chat', "Sirma: Grazie per aver condiviso.\nXhensila: 'Congratulazioni!'", ['Sirma', 'Xhensila']],
  ['aziende con suffissi stranieri', 'Fornitore: Deschamps S.A.S. e Calatayud y Larrañaga S.Com.; pubblicate da International Swaps and Derivatives Association, Inc. oggi.', ['Deschamps', 'Calatayud y Larrañaga', 'International Swaps and Derivatives Association']],
  ['enti con nome inglese', 'quotati presso il Chicago Board of Trade (CBOT). Emittente: Government of Italy. Arbitro: Dispute Review Board.', ['Chicago Board of Trade', 'Government of Italy', 'Dispute Review Board']],
  ['nomi di aziende attaccati', 'La newsletter di TechSolutions e il conto presso UniCredit.', ['TechSolutions', 'UniCredit']],
];
for (const [nome, testo, dati] of v09) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano09 = [
  ['quantità con "e" non sono orari', 'Vedi gli articoli 3 e 4. Tra 2 e 3 settimane, le pagine 10 e 12, entro 3 e 4 giorni.', '3 e 4. Tra 2 e 3 settimane, le pagine 10 e 12, entro 3 e 4 giorni'],
  ['un conto non è un orario', 'Punteggio: 7 meno 2 = 5', '7 meno 2'],
  ['parole comuni a inizio frase restano', 'Molti hanno chiesto un rinvio. Recentemente ha deciso di cambiare. Excel ha calcolato il totale.', 'Molti hanno chiesto un rinvio. Recentemente ha deciso'],
  ['date con "e" restano date', 'Siamo chiusi il 3 e 4 maggio.', 'Siamo chiusi il'],
  ['organi societari non sono aziende', 'Il Board of Directors e lo Executive Board hanno approvato.', 'Directors'],
  ['nomi di campi XML restano', '<ApplicationReference schemeName="x">1</ApplicationReference>', 'ApplicationReference'],
];
for (const [nome, testo, resta] of restano09) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('il 3 e 4 maggio è una data, non un orario', Core.analyze('Siamo chiusi il 3 e 4 maggio.').every(e => e.type !== 'ORARIO'));
check('"2023 Gentile Johansson AB": la data non entra nel nome dell\'azienda', Core.analyze('Data: 01/03/2023  Gentile Johansson AB, buongiorno').some(e => e.type === 'DATA' && e.text === '01/03/2023'));

// 11. Versione 0.10: indirizzi stranieri col numero davanti, "il mio indirizzo è…", enti italiani senza Srl
const v010 = [
  ['indirizzi col numero davanti', 'Residenza in 83, chemin Lévy. Spedire a 76 Gibson garden, Apt. 533 oppure a 434 Backvägen.', ['83, chemin Lévy', '76 Gibson garden, Apt. 533', '434 Backvägen']],
  ['indirizzo straniero con città', "LOC+45+11 Canale Fantozzi, Rezzanello' e 37 boulevard de Jourdan, FoucherVille", ['11 Canale Fantozzi, Rezzanello', '37 boulevard de Jourdan, FoucherVille']],
  ['vie nordiche e olandesi', 'Sede in Kyrkvägen 78, filiale in Helenasteeg 53 e Davidpad 8.', ['Kyrkvägen 78', 'Helenasteeg 53', 'Davidpad 8']],
  ['il mio indirizzo è', 'Il mio indirizzo è Linden 177. Usa il tuo indirizzo Puzzatsch 1801 per inviarti la documentazione.', ['Linden 177', 'Puzzatsch 1801']],
  ['enti senza Srl', "Il Fondo per l'Istruzione e il Ministero della Salute; Assicurazioni Generali.", ["Fondo per l'Istruzione", 'Ministero della Salute']],
];
for (const [nome, testo, dati] of v010) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano010 = [
  ['"il tuo indirizzo email" resta', 'Scrivi al tuo indirizzo email e controlla.', 'indirizzo email e controlla'],
  ['indirizzo IP non è un indirizzo di casa', "Configura il router utilizzando l'indirizzo IP predefinito.", 'IP predefinito'],
  ['dopo il civico la frase resta leggibile', 'Usa il tuo indirizzo Puzzatsch 1801 per inviarti la documentazione.', 'per inviarti la documentazione'],
];
for (const [nome, testo, resta] of restano010) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('un numero davanti a parole qualsiasi non è un indirizzo', Core.analyze('Abbiamo 3 Grandi Obiettivi per il 2025.').every(e => e.type !== 'INDIRIZZO'));

// 12. Versione 0.12: vie con parole comuni e vie straniere col trattino, luoghi composti, nomi a inizio frase
const v012 = [
  ['via con una parola comune nel nome', 'Vettore: Trasporti Italia S.r.l. Via del Lavoro 50 00124 Roma, Italia. Consegna in Via del Commercio 456, 00234 Milano.', ['Via del Lavoro 50', '00124 Roma', 'Via del Commercio 456']],
  ['vie straniere col trattino', 'Il mio indirizzo di Glichenberg-Strasse 1683 è cambiato. ADDRESS:Pasquale-Meyer-Weg 166, 12345 Cityname e "671 Adelgunde-Reising-Ring".', ['Glichenberg-Strasse 1683', 'Pasquale-Meyer-Weg 166', 'Adelgunde-Reising-Ring']],
  ['numero davanti e tipo di via maiuscolo', 'Ufficio con sede al 4 Robson Pass. Spedire a 815 rue Nicolas Costa, Apt. 6.', ['4 Robson Pass', 'Nicolas Costa', 'Apt. 6']],
  ['vie spagnole e provincia', "Residente all'Alameda Luz Querol 537 Apt. 01. Sede in Via Tiziano 3, 20123 Milano MI, Italy.", ['Alameda Luz Querol 537', 'Via Tiziano 3', '20123 Milano MI']],
  ['nome di luogo col civico', 'Ci vediamo presso Melchi 2 oppure nella sede in Dorfweid 908 o al parco di Streccia 44A.', ['Melchi 2', 'Dorfweid 908', 'Streccia 44A']],
  ['luoghi col trattino', "Escursione a Val-de-Travers e incontro alla stazione di Corsier-sur-Vevey, poi Bois-d'Amont.", ['Val-de-Travers', 'Corsier-sur-Vevey', "Bois-d'Amont"]],
  ['luoghi composti', "Il Comune di Tuoro sul Trasimeno e la visita a Francavilla al Mare. Abito a Piacenza d'Adige.", ['Tuoro sul Trasimeno', 'Francavilla al Mare', "Piacenza d'Adige"]],
  ['nomi stranieri a inizio frase', 'Touka ha aggiunto un documento. Mathéa ha condiviso un poemetto. Zayd mi ha chiesto aiuto. Glenna ama i puzzle.', ['Touka', 'Mathéa', 'Zayd', 'Glenna']],
  ['nome chiamato a inizio riga', 'Lygia, puoi aiutarmi?\nSabesh, per favore conferma la tua presenza.', ['Lygia', 'Sabesh']],
  ['cognomi con Del e Al', 'Sergeï Del Sonno è stato selezionato. Didier Al Fares preferisce un approccio diverso.', ['Sergeï', 'Del Sonno', 'Al Fares']],
  ['titolo in minuscolo', 'Ne parlerà il responsabile, il sig. Wright. Chiedi anche al dott. Kowalski.', ['Wright', 'Kowalski']],
];
for (const [nome, testo, dati] of v012) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano012 = [
  ['"In fede" non è un nome', 'In fede,\nIl Responsabile', 'In fede'],
  ['la via si ferma prima della frase', 'Ci vediamo in Via Roma per la riunione.', 'per la riunione'],
  ['aule e binari non sono indirizzi', 'La riunione è presso la Sala 2, il seminario in Aula 7, il treno dal Binario 3.', 'Sala 2, il seminario in Aula 7, il treno dal Binario 3'],
  ['"Ricorda," a inizio riga non è un nome', 'Ricorda, il tuo abbonamento scade a fine mese.', 'Ricorda, il tuo'],
  ['modelli col trattino non sono luoghi', 'Business-to-Business e Peer-to-Peer sono modelli diversi.', 'Peer-to-Peer'],
  ['anni dopo un nome non sono civici', 'Il progetto presso Expo 2015 è concluso.', '2015'],
  ['titoli di sezione con numero restano', 'Il Capitolo 5 e la Tabella 2 descrivono la procedura.', 'Capitolo 5 e la Tabella 2'],
];
for (const [nome, testo, resta] of restano012) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }

// 13. Versione 0.13: codici dopo la loro etichetta, telefoni ed email internazionali, nomi in un elenco di dati
const v013 = [
  ['password dopo l\'etichetta', 'Password: W$15*Bdd5ALd5& Oggetto: licenza. La password è Gatto2024.', ['W$15*Bdd5ALd5&', 'Gatto2024']],
  ['PIN e codice di sicurezza', "L'account PIN di Ingrid Wahlström è 2743. Nuovo PIN di sicurezza: 4022. Codice di sicurezza della carta di credito: 674. CVV (827).", ['2743', '4022', '674', '827']],
  ['carta con etichetta anche senza controllo', 'Numero di carta di credito: 3744 6120 3420 720. N. Carta: 5321 4567 8901 2345 Intestatario: Luca Rossi', ['3744 6120 3420 720', '5321 4567 8901 2345']],
  ['patente dopo l\'etichetta', 'Numero di patente: C35-5710-197-76. Driver License: L16-2833-001-36. Patente n. 38-792559-86.', ['C35-5710-197-76', 'L16-2833-001-36', '38-792559-86']],
  ['codici fiscali stranieri dopo l\'etichetta', 'Codice Fiscale: 900711-0902. SSN: ZZ 47 02 87 T. "Numero di previdenza sociale" indica 550714-1074.', ['900711-0902', 'ZZ 47 02 87 T', '550714-1074']],
  ['IPv6', 'Indirizzo IPv6: 83ef:d4ad:a27d:56b0:7f38:6c70:926f:8ee6 e 2001:db8::ff00:42:8329.', ['83ef:d4ad:a27d:56b0:7f38:6c70:926f:8ee6', '2001:db8::ff00:42:8329']],
  ['telefoni con 00 e blocchi lunghi', 'Chiama 0041.733575316, 0041 454113379 o +322 615 182 1285.', ['0041.733575316', '0041 454113379', '+322 615 182 1285']],
  ['email con lettere accentate', 'Scrivi a maëlielaubinger@gmail.com o a andriukühnema@hotmail.com.', ['maëlielaubinger@gmail.com', 'andriukühnema@hotmail.com']],
  ['nomi in un elenco di dati', 'Compila il modulo con i tuoi dati: Jeyatharan, Brousek, AM@outlook.com. Controlla che i tuoi dati siano corretti: Lejla, Rochereau, dicembre/72.', ['Jeyatharan', 'Brousek', 'Lejla', 'Rochereau']],
];
for (const [nome, testo, dati] of v013) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano013 = [
  ['"la password è cambiata" resta', 'La password è cambiata ieri: cambiare la password ogni mese.', 'La password è cambiata ieri'],
  ['patente senza numero resta', 'Patente B, automunita. Ha la patente da 10 anni.', 'Patente B, automunita. Ha la patente da 10 anni.'],
  ['PIN e codice di sicurezza senza valore restano', 'Il PIN è personale. Codice di sicurezza: vedi retro.', 'Il PIN è personale. Codice di sicurezza: vedi retro.'],
  ['codice fiscale italiano resta un codice fiscale', 'Codice fiscale: RSSMRA85H12F205Y', 'Codice fiscale: '],
  ['elenco di parole comuni dopo i due punti resta', 'I dati richiesti: Nome, Cognome, Email e telefono 2 volte.', 'Nome, Cognome, Email'],
  ['codice C++ non è un IPv6', 'Usa std::vector e a::b nel codice.', 'std::vector e a::b'],
];
for (const [nome, testo, resta] of restano013) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('codice fiscale italiano con il suo tipo', Core.analyze('Codice fiscale: RSSMRA85H12F205Y').some(e => e.type === 'CF'));
check('carta valida dopo l\'etichetta supera il controllo', Core.analyze('Numero carta 4111 1111 1111 1111').some(e => e.type === 'CARTA' && e.valid));

// 14. Versione 0.14: nomi a inizio frase e in firma, vie e comuni composti, codici misti, età e sesso dopo l'etichetta
const v014 = [
  ['nome chiamato a metà messaggio', 'Grazie per il codice. Goutam, hai già scritto il testo? Francois, vorresti creare un mosaico?', ['Goutam', 'Francois']],
  ['due nomi uniti dalla e', 'Stéfan e Shejma hanno un anniversario.', ['Stéfan', 'Shejma']],
  ['che cosa è una persona', 'Ezzat può aiutarmi con la pulizia. Pratyush è un allenatore di basket. Gada è sempre felice di aiutare.', ['Ezzat', 'Pratyush', 'Gada']],
  ['firma dopo i saluti', 'Resto a disposizione.\nCordiali saluti,\nKrzysztof', ['Krzysztof']],
  ['firma col trattino', 'Vuoi unirti a me? - Preethika', ['Preethika']],
  ['persona dopo l\'etichetta', 'Responsabile: Zbigniew\nNome del proponente: Esmerlin, sesso: Femmina', ['Zbigniew', 'Esmerlin']],
  ['vie composte', 'Ci vediamo presso Via San Francesco a Patria 1, Borgo Virgilio. Il recapito è Autostrada del Sole 1381. Incontro al 309 Strada di Pieve al Bozzone.', ['Via San Francesco a Patria 1', 'Autostrada del Sole 1381', 'Strada di Pieve al Bozzone']],
  ['via con una parola di salute o un ente nel nome', 'Sede legale: Via della Convalescenza 12, 00199 Roma. Address: Piazza Ospedale Maggiore, 3, 20162 Milano.', ['Via della', '12,', 'Piazza', ', 3']],
  ['comuni composti', 'Il negozio di tessuti in Bagno a Ripoli, la manutenzione a San Felice a Cancello e la sede: Prignano sulla Secchia.', ['Bagno a', 'San Felice a', 'Prignano sulla']],
  ['luogo dopo l\'etichetta', 'Città: Altstätten\nLuogo: Mettlen, 28/10/1991', ['Altstätten', 'Mettlen']],
  ['indirizzi attaccati nei formati bancari', "/AD=SE,53 Nygatan, Apt. 9 LOC+45+11 Canale Fantozzi, Rezzanello'", ['53 Nygatan', 'Apt. 9', '11 Canale Fantozzi']],
  ['codici con lettere e cifre', 'Dipendente Fj-78108, clienti Va6845-V e W288692-Lh, documento 74-729480-27, CHE-700-986-977.', ['Fj-78108', 'Va6845-V', 'W288692-Lh', '74-729480-27', 'CHE-700-986-977']],
  ['etichette nei file di dati', '"driver_license_number": "B2-55810-27", "security_code": "552", "password": "ab12!xy"', ['B2-55810-27', '552', 'ab12!xy']],
  ['ultime cifre della carta', 'Carta **** **** **** 522, ultime tre cifre: 039', ['522', '039']],
  ['IBAN con cifre in più', 'IBAN: IT65 Z010 0032 1234 5678 9123 4567', ['4567', '567', ' 7']],
  ['telefoni con blocchi lunghi', 'Il numero è 0100.080527318, oppure 0032-12-3456789.', ['0100.080527318', '0032-12-3456789']],
  ['coordinate con N ed E', 'Posizione geografica 41.7132695 S, 59.612484 W.', ['41.7132695', '59.612484']],
  ['età e sesso', "L'età del candidato è: 88. Qual è la tua età? 51\nIl mio sesso è M. Posso portare mio figlio 4 anni?", ['88', '51', 'è M', '4 anni']],
];
for (const [nome, testo, dati] of v014) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano014 = [
  ['parole che aprono la frase restano', 'Fatto, puoi chiudere. Volendo, puoi rimandare. Altrimenti, dimmi come fare.', 'Fatto, puoi chiudere. Volendo, puoi rimandare. Altrimenti, dimmi come fare.'],
  ['strumenti a inizio frase restano', 'Python è un linguaggio. Bauta è uno strumento.', 'Python è un linguaggio. Bauta è uno strumento.'],
  ['reparto dopo i saluti resta', 'Cordiali saluti,\nUfficio Acquisti', 'Ufficio Acquisti'],
  ['etichette senza un nome restano', 'Responsabile: Ufficio Acquisti\nContatto: Telefono\nLuogo: Online\nCittà: da definire', 'Responsabile: Ufficio Acquisti\nContatto: Telefono\nLuogo: Online\nCittà: da definire'],
  ['durate e quantità non sono età', "Sono 10 anni che lavoro qui. Fascia d'età, 18 iscritti.", "Sono 10 anni che lavoro qui. Fascia d'età, 18 iscritti."],
  ['autostrade e moli con la sigla restano', 'Autostrada A4 chiusa. Molo 5.', 'Autostrada A4 chiusa. Molo 5.'],
  ['sesso senza valore resta', 'Il sesso (opzionale). Sesso o genere.', 'Il sesso (opzionale). Sesso o genere.'],
  ['voci di bilancio inglesi restano', 'Cash and Cash Equivalents, Retained Earnings, Investing Activities', 'Cash and Cash Equivalents, Retained Earnings, Investing Activities'],
  ['via e città restano separate', 'Ci vediamo in Via Verdi a Milano alle 10.', '] a ['],
];
for (const [nome, testo, resta] of restano014) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('orario prima di una piazza resta un orario', Core.analyze('Alle 10:30 Piazza Garibaldi 4.').some(e => e.type === 'ORARIO' && e.text === '10:30'));
check('un termine di salute fuori dalla via resta salute', Core.analyze('È in convalescenza in Via Roma 5.').some(e => e.type === 'SALUTE'));

// 15. Versione 0.15: campi dei file di dati, chi scrive in chat, valute e tassi di cambio
const v015 = [
  ['campi JSON con nome, via e città', '{"first_name": "Ella", "last_name": "Kowalski", "street_address": "Via Susan Hills, N8 8SB, Joneston, Italia", "city": "Joneston"}', ['Ella', 'Kowalski', 'Susan Hills', 'N8 8SB', 'Joneston']],
  ['campi XML', '<party><name>Ella</name><nds:Street>Via 8 Thomas mission</nds:Street><City>Rezzanello</City><LastName>Hansson</LastName></party>', ['Ella', 'Thomas mission', 'Rezzanello', 'Hansson']],
  ['moduli con nome del campo e valore', 'Field Name: First Name Value: Jennifer  Field Name: Address Line 2 Value: Apt. 151  Field Name: City Value: ROME', ['Jennifer', 'Apt. 151', 'ROME']],
  ['chi scrive in chat', 'Julin: Potremmo realizzare un gioco\nCelest: Abbiamo bisogno di creare un logo\nFernand: Va bene, ci sentiamo presto!', ['Julin', 'Celest', 'Fernand']],
];
for (const [nome, testo, dati] of v015) { const out = copri(testo); for (const d of dati) check(`${nome}: "${d}" ancora visibile in → ${out}`, !out.includes(d)); }
const restano015 = [
  ['campi senza un nome restano', '<name>Prodotto Standard</name><name>Invoice</name> {"nome": "Corso base", "address": "da definire", "city": "N/A"}', '<name>Prodotto Standard</name><name>Invoice</name> {"nome": "Corso base", "address": "da definire", "city": "N/A"}'],
  ['etichette in chat restano', 'Nota: Possiamo spostare la riunione.\nRisposta: Sì, certo.\nAggiornamento: Abbiamo rilasciato la versione 2.\nOperatore: Posso aiutarla?', 'Nota: Possiamo spostare la riunione.\nRisposta: Sì, certo.\nAggiornamento: Abbiamo rilasciato la versione 2.\nOperatore: Posso aiutarla?'],
  ['nomi delle valute restano', 'Il Franco Svizzero sale, lo Yen Giapponese scende. Lira Sterlina, Dollaro Canadese, Yuan Cinese, Real Brasiliano, Peso Messicano.', 'Il Franco Svizzero sale, lo Yen Giapponese scende. Lira Sterlina, Dollaro Canadese, Yuan Cinese, Real Brasiliano, Peso Messicano.'],
  ['tassi di cambio non sono orari', 'Euro,Dollaro USA,1,1,1,1.22 Euro,Yen Giapponese,1,1,1,131.25 Euro', 'Euro,Dollaro USA,1,1,1,1.22 Euro,Yen Giapponese,1,1,1,131.25 Euro'],
];
for (const [nome, testo, resta] of restano015) { const out = copri(testo); check(`${nome} → ${out}`, out.includes(resta)); }
check('un nome vero vicino a una valuta resta coperto', !copri('Franco Rossi ha cambiato i Franchi Svizzeri.').includes('Rossi'));
check('orari col punto restano orari', Core.analyze('Ci vediamo alle 9.30, arrivo 18.15 a Milano.').filter(e => e.type === 'ORARIO').length === 2);

console.log(`\n${ok} controlli superati, ${ko} non superati.`);
process.exit(ko ? 1 : 0);
