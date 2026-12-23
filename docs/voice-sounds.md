# Sounds of the spoken Latin

`tools/voice/latin.py` turns Latin with macrons into phonemes for Rome about AD 95. Tests: `python3 tools/voice/test_latin.py`.

    python3 tools/voice/latin.py "Tollite scūta!" --register formal --format ipa
    ˈtɔllɪtɛ ˈskuːta

Formats: `ipa`, `segments` (one sound per line with flags and length), `json` (all of it, plus pitch and warnings). **Read the warnings:** a missing macron gives a wrong word.

Grades: A attested, R reconstructed, D disputed, S assumed. "A" means the form existed, not that every fighter used it.

## Writing the input

- Macron = long. No mark or breve = short. `v` and `j` are always consonants.
- `ë ï` start a new syllable. An acute (`Valérī`) forces the stress.
- Punctuation makes a pause and sets the melody. Words join only inside a phrase. `--no-link` stops joining.

## Both registers

| Rule | Grade |
|---|---|
| Stress on the second last syllable if heavy, otherwise on the third last | A |
| c and g always hard; qu = [kʷ]; gn = [ŋn] | R |
| i between vowels is double: cuius [ˈkʊjjʊs] | A |
| b before s or t = [p]: urbs, obtineō | A |
| Vowel before ns and nf is long, n is lost | R |
| Double consonants are held twice as long | A |
| l clear before e, i and in ll, dark elsewhere | R |
| Short i, u, e, o are more open: [ɪ ʊ ɛ ɔ] | D |
| missum est = missumst; short end vowels drop before a vowel | R |
| armaque = ármaque, virumque = virúmque | D |
| Samnīs, illīc stressed at the end | D |
| Light second stress on the first syllable of long words | S |

## Differences

Formal: herald, editor, officers. Everyday: trainer, gladiators, crowd. Referee: formal for orders, everyday for talk (S).

| Sound | Formal | Everyday | Grade |
|---|---|---|---|
| h | light [h] | silent; mihi = mī, nihil = nīl | A |
| ae, oe | [ae̯], [oe̯] | [ɛː], [eː] | D |
| au | [au̯] | same, but plōstrum, cōda, cōpō, ōricla | A |
| v between vowels | [w] | [β] | D |
| final -m | long nasal vowel | short nasal vowel | R |
| n before s | long nasal vowel | long plain vowel | R |
| ph, th, ch | with a puff of air | p, t, k | A |
| y | [ʏ], [yː] | [ɪ], [iː] | R |
| single r between vowels | trill | tap | S |
| equus | [ˈɛkʷʊs] | [ˈɛkʊs] | A |
| unstressed e before a vowel | [e] | [i] | A |
| homō, volō, sciō, putō | long o | short o | A |
| calidus, oculus | full | caldus, oclus | A |
| long vowel or -m before a vowel | short, still heard | dropped | R |

## Doubtful choices

- **Vowel quality.** Allen has open short vowels. Calabrese gives short and long the same quality. Use `--vowels calabrese` to hear the other view.
- **-que.** Late grammarians stress the syllable before it, always. Allen and Pultrová apply the normal rule. We follow them.
- **End stress.** Quintilian says the last syllable never has it. Later grammarians name these words as exceptions. We follow the later ones.
- **ae and v.** Both changes had begun by AD 95, but nobody can say how far they had gone in Rome.
- **Second stress.** Probert finds almost no ancient evidence.
- **Melody and length in milliseconds.** No evidence survives. Commands start high and fall, yes/no questions rise, question words start high. Judge by ear.

## Limits

The tool has no dictionary. It guesses consonant i after a prefix (coniungō) and says so. It does not see the prefix in ab-ripiō or most uses of -ne and -ve. Hidden length before two consonants (sānctus) must be marked by hand.

## Sources

Read online:
- Quintilian: [accent 1.5.30](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/1.5.29-1.5.31), [h 1.5.20](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/1.5.18-1.5.22), [aiio 1.4.11](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/1.4.10-1.4.12), [caldus 1.6.19](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/1.6.19-1.6.20), [b as p 1.7.7](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/1.7.7-1.7.8), [final m 9.4.40](https://cts.perseids.org/read/latinLit/phi1002/phi001/perseus-eng2/9.4.39-9.4.40)
- [Suetonius, Vespasian 22](https://lexundria.com/suet_ves/22/r): plaustra and plostra
- [Cser, phonology of Classical Latin](https://real-d.mtak.hu/896/7/dc_1106_15_doktori_mu.pdf), in part: l, gn, double i, nasal vowels
- [Adamik 2017](https://iris.unive.it/retrieve/1ade74bc-8128-4226-8224-f85a886f287c/Adamik_On%20the%20Vulgar%20Latin%20merger%20of%20b%20and%20w_Pallas_103_2017.pdf): v from the first century. It has no data for Rome.
- [Pultrová 2012](https://karolinum.cz/data/clanek/323/Philologica_3_2012_final_Pultrova.pdf): -que. [Probert 2025](https://www.indogermanistik.uni-muenchen.de/eciec_44/eciec_44_handouts/23_probert_eciec_2025_handout.pdf): second stress
- [Overview with references](https://en.wikipedia.org/wiki/Sonus_medius): vowel quality, ae, Calabrese

Not opened, used from general knowledge or through the works above: Allen, Vox Latina; Weiss, Outline; Calabrese 2005; the late grammarians. The rows for ph/th/ch, y, equus, short -o and unstressed e rest on these. Check them before quoting a page.
