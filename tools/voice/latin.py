#!/usr/bin/env python3
"""Latin text with macrons -> phonemes, as spoken in Rome about AD 95. Rules and sources: docs/voice-sounds.md

  latin.py "Tollite scūta!" [--register formal|everyday] [--format ipa|segments|json] [--vowels allen|calabrese] [--no-link]

Input: macron = long, no mark or breve = short. A diaeresis (poëta, Gāïus) starts a new syllable.
An acute (Valérī) forces the stress. v and j are always consonants; u and i are sorted out by rule.
Warnings about doubtful input go to stderr (and into the JSON).
"""
import argparse, json, re, sys, unicodedata

MACRON, BREVE, DIAER, ACUTE = '\u0304', '\u0306', '\u0308', '\u0301'
NASAL = '\u0303'
VOWELS = 'aeiouy'
STOPS = {'p', 'b', 't', 'd', 'k', 'ɡ', 'pʰ', 'tʰ', 'kʰ', 'kʷ', 'ɡʷ'}
VELAR = {'k', 'ɡ', 'kʰ', 'kʷ', 'ɡʷ'}
LABIAL = {'p', 'b', 'pʰ', 'm'}
DIPH = {'ae': 'ae̯', 'au': 'au̯', 'oe': 'oe̯', 'eu': 'ɛu̯', 'ui': 'ʊi̯', 'ei': 'ɛi̯'}
SHORT = {'allen': dict(a='a', e='ɛ', i='ɪ', o='ɔ', u='ʊ', y='ʏ'), 'calabrese': dict(a='a', e='ɛ', i='i', o='ɔ', u='u', y='y')}
LONG = {'allen': dict(a='a', e='e', i='i', o='o', u='u', y='y'), 'calabrese': dict(a='a', e='ɛ', i='i', o='ɔ', u='u', y='y')}

# feature, formal, everyday, grade of the everyday form in Rome about AD 95 (A attested, R reconstructed, D disputed, S assumed)
DIFFERENCES = [
    ('h', 'light [h]', 'silent; two like vowels then join (mihi, nihil, cohors)', 'A'),
    ('ae, oe', '[ae̯] [oe̯]', '[ɛː] [eː]', 'D'),
    ('au', '[au̯]', '[au̯], but [oː] in a short list of words', 'A'),
    ('v between vowels', '[w]', '[β]', 'D'),
    ('final -m', 'long nasal vowel', 'short nasal vowel', 'R'),
    ('n before s', 'n lost, vowel long and nasal', 'n lost, vowel long, not nasal', 'R'),
    ('ph th ch', '[pʰ tʰ kʰ]', '[p t k]', 'A'),
    ('y', '[ʏ yː]', '[ɪ iː]', 'R'),
    ('single r between vowels', 'trill [r]', 'tap [ɾ]', 'S'),
    ('quu', '[kʷʊ]', '[kʊ]', 'A'),
    ('unstressed e before a vowel', '[e]', '[i]', 'A'),
    ('-ō in homō, volō, sciō and a few more', 'long', 'short', 'A'),
    ('calidus, oculus, auricula', 'full', 'caldus, oclus, ōricla', 'A'),
    ('long vowel or -m before a vowel in the next word', 'kept, but short', 'dropped', 'R'),
]

EU = {'seu', 'neu', 'ceu', 'heu', 'eheu', 'heus', 'orpheus', 'perseus', 'theseus', 'prometheus', 'atreus', 'peleus', 'eleuther'}
UI = {'cui', 'huic', 'hui', 'cuique', 'cuiquam', 'cuipiam'}
EI = {'ei', 'hei', 'dein', 'deinde', 'deinceps'}
I_VOWEL = {'io', 'iens', 'ierunt', 'iere', 'ierat', 'ierant', 'iero', 'ieris', 'ierit', 'iambus', 'iambi', 'iaspis', 'ionia', 'gaius', 'gai', 'gaio', 'gaium', 'gaia'}
J_STEM = r'(?=u[nvdgrx]|us[st]|ut[our]|ume|ac[ei]|ec[eit])'  # iungō, iuvō, iūdicō, iugum, iūrō, coniux, iūstus, iussus, iūtor, iaceō, iēcī, iectus
J_PREFIX = re.compile(r'^(ad|con|in|ab|sub|ob|dis|per|inter|circum|trans|prae|pro|de|e|tra|di|re)i' + J_STEM)
J_HIDDEN = re.compile(r'^(ad|con|in|ab|sub|ob|dis|re)(?=ic[ie])')  # adiciō = adjiciō, reiciō = rejjiciō
SW = re.compile(r'^(as|con|dis|per)?su(?=a[dv]|as[ieou]|e(?:sc|v|t))')
CO_SPLIT = re.compile(r'^co(?=e(?:o|u|a|i|g|rc|m|gi))')
FINAL_STRESS = {'illīc', 'illūc', 'illāc', 'illinc', 'illunc', 'istīc', 'istūc', 'istāc', 'istinc', 'adhūc', 'posthāc', 'antehāc',
                'nostrās', 'vestrās', 'samnīs', 'campānās', 'arpīnās', 'addūc', 'addīc', 'ēdūc', 'prōdūc', 'redūc'}
FACIO = re.compile(r'^(cale|pate|made|tepe|lique|assue|satis|bene|male|are)f(ac[iu]|i[st]$)')
PROCLITIC = {'et', 'ac', 'in', 'ad', 'ab', 'ā', 'ex', 'ē', 'dē', 'cum', 'per', 'prō', 'sub', 'ob', 'sī', 'ut', 'nec', 'sed', 'aut', 'vel', 'at'}
SHORT_O = {'homō', 'volō', 'sciō', 'nesciō', 'putō', 'rogō', 'amō'}
POPULAR = [(r'^plaustr', 'plōstr'), (r'^caud(?=[aāe])', 'cōd'), (r'^caupō', 'cōpō'), (r'^auricul', 'ōricl'),
           (r'^calid', 'cald'), (r'^ocul', 'ocl')]
NOT_QUE = {'atque', 'neque', 'quoque', 'itaque', 'undique', 'usque', 'quisque', 'quaeque', 'quodque', 'quemque', 'quinque', 'denique',
           'uterque', 'utraque', 'utrumque', 'plerique', 'pleraque', 'plerumque', 'ubique', 'utique', 'namque', 'cumque', 'quicumque', 'absque', 'peraeque', 'aeque'}
FINAL_SHORT = {'ego', 'modo', 'duo', 'cito', 'mihi', 'tibi', 'sibi', 'ubi', 'ibi', 'nisi', 'quasi', 'ita', 'heu', 'eheu', 'hei', 'cui', 'hui', 'seu', 'neu', 'ceu',
               'homo', 'volo', 'scio', 'nescio', 'puto', 'rogo'}
QUESTION = {'quis', 'quid', 'quī', 'quae', 'quod', 'quem', 'quō', 'ubi', 'unde', 'cūr', 'quandō', 'quōmodo', 'quot', 'quālis', 'quantus', 'uter', 'quārē'}


def plain(w):
    return ''.join(c for c in unicodedata.normalize('NFD', w.lower()) if not unicodedata.combining(c))


def nfc(w):
    return unicodedata.normalize('NFC', w.lower())


def is_v(p):
    return p is not None and 'v' in p


def V(v, long=False, nasal=False, acute=False):
    return dict(v=v, long=long, nasal=nasal, acute=acute)


def C(c, **k):
    return dict(c=c, **k)


def letters(word):
    """[[letter, marks]] with æ and œ taken apart."""
    out = []
    for ch in unicodedata.normalize('NFD', word.lower().replace('æ', 'ae').replace('œ', 'oe')):
        if unicodedata.combining(ch):
            if out:
                out[-1][1].add(ch)
        else:
            out.append([ch, set()])
    return out


def parse(word, notes):
    """Letters to phonemes. notes gets (code, message)."""
    L = letters(word)
    bare = ''.join(l for l, _ in L)
    n = len(L)
    at = lambda i: L[i][0] if 0 <= i < n else ''
    mark = lambda i, m: 0 <= i < n and m in L[i][1]
    vow = lambda i: at(i) != '' and at(i) in VOWELS
    cons_i, cons_u, split, insert_j, single_j = set(), set(), set(), None, None

    m = J_PREFIX.match(bare)
    if m and not mark(m.end() - 1, DIAER) and not mark(m.end() - 1, MACRON):
        cons_i.add(m.end() - 1)
        single_j = m.end() - 1
        notes.append(('i-consonant', 'i after the prefix read as a consonant; write j or ï to be sure'))
    m = J_HIDDEN.match(bare)
    if m and not mark(m.end(), DIAER) and not mark(m.end(), MACRON):
        insert_j = m.end()
        notes.append(('hidden-j', 'read with a consonant i, as in adjiciō; write ï to stop this'))
    m = SW.match(bare)
    if m and not mark(m.end() - 1, MACRON):
        cons_u.add(m.end() - 1)
    m = CO_SPLIT.match(bare)
    if m:
        split.add(m.end())

    out, i = [], 0
    while i < n:
        ch, mk = L[i]
        if i == insert_j:
            if is_v(out[-1]):
                out[-1]['long'] = False
                out.append(C('j', gem=True))
            out.append(C('j', gem=is_v(out[-1]) or bool(out[-1].get('gem'))))
            insert_j = None
        prev_v = is_v(out[-1]) if out else False
        if ch in VOWELS:
            free = not (mk & {MACRON, DIAER, ACUTE})
            if ch == 'i' and free and vow(i + 1) and i not in cons_i:
                if i == 0 and at(1) != 'i' and bare not in I_VOWEL:
                    cons_i.add(i)
                elif prev_v and bare not in I_VOWEL:
                    cons_i.add(i)
            if ch == 'i' and i in cons_i:
                if prev_v and i != single_j:  # maior = [maj.jɔr]; a macron there marks the syllable, not the vowel
                    if out[-1]['long']:
                        out[-1]['long'] = False
                        notes.append(('macron-before-i', 'read as short vowel plus double [jj]; the macron marks a heavy syllable'))
                    out.append(C('j', gem=True))
                    out.append(C('j', gem=True))
                else:
                    out.append(C('j'))
                i += 1
                continue
            if ch == 'u' and free and vow(i + 1) and (i in cons_u or i == 0 or prev_v):
                if i not in cons_u:
                    notes.append(('u-for-v', 'u read as consonant v; write v'))
                out.append(C('w'))
                i += 1
                continue
            pair = ch + at(i + 1)
            if (pair in DIPH and not mk & {MACRON, DIAER, BREVE} and not mark(i + 1, MACRON) and not mark(i + 1, DIAER) and not mark(i + 1, BREVE)
                    and i + 1 not in split and not (pair[1] in 'ui' and vow(i + 2))
                    and (pair in ('ae', 'au', 'oe') or (pair == 'eu' and (bare in EU or (i == 0 and not re.match('eu(m$|nd|nt)', bare)))) or (pair == 'ui' and bare in UI) or (pair == 'ei' and bare in EI))):
                out.append(V(pair, True, acute=ACUTE in mk or mark(i + 1, ACUTE)))
                i += 2
                continue
            out.append(V(ch, MACRON in mk, acute=ACUTE in mk))
            i += 1
            continue
        if ch == 'q':
            if at(i + 1) == 'u':
                out.append(C('kʷ'))
                i += 2
                continue
            notes.append(('unknown', 'q without u'))
            out.append(C('k'))
        elif ch == 'g' and at(i - 1) == 'n' and at(i + 1) == 'u' and vow(i + 2) and not mark(i + 1, MACRON) and not mark(i + 1, DIAER):
            out.append(C('ɡʷ'))
            i += 2
            continue
        elif ch in 'ptcr' and at(i + 1) == 'h' and not bare.startswith('posth'):
            out.append(C({'p': 'pʰ', 't': 'tʰ', 'c': 'kʰ', 'r': 'r'}[ch]))
            i += 2
            continue
        elif ch == 'x':
            out += [C('k'), C('s')]
        elif ch == 'z':
            out += [C('z', gem=True), C('z', gem=True)] if prev_v and vow(i + 1) else [C('z')]
        elif ch in 'bdfhlmnprst':
            out.append(C(ch))
        elif ch in 'ckgvj':
            if ch == 'j' and prev_v and vow(i + 1) and not (i <= 4 and re.match(r'(prae|pro|de|e|tra|di|re)j' + J_STEM, bare)):
                out[-1]['long'] = False
                out.append(C('j', gem=True))
            out.append(C({'c': 'k', 'k': 'k', 'g': 'ɡ', 'v': 'w', 'j': 'j'}[ch], **({'gem': True} if out and out[-1].get('gem') and ch == 'j' else {})))
        else:
            notes.append(('unknown', f'"{ch}" is not a Latin letter; left out'))
        i += 1
    return out


def everyday(P, bare):
    out = []
    for i, p in enumerate(P):  # h goes, like vowels join
        if p.get('c') == 'h':
            continue
        if is_v(p) and i > 1 and P[i - 1].get('c') == 'h' and is_v(P[i - 2]) and out[-1]['v'] == p['v'] and len(p['v']) == 1:
            out[-1]['long'] = True
            out[-1]['acute'] |= p['acute']
            continue
        out.append(p)
    for i, p in enumerate(out):
        nxt = out[i + 1] if i + 1 < len(out) else None
        if is_v(p):
            if p['v'] in ('ae', 'oe'):
                p.update(v={'ae': 'ɛ', 'oe': 'e'}[p['v']])
            elif p['v'] == 'y':
                p['v'] = 'i'
            continue
        c = p['c']
        if c in ('pʰ', 'tʰ', 'kʰ'):
            p['c'] = c[0]
        elif c == 'kʷ' and is_v(nxt) and nxt['v'] == 'u':
            p['c'] = 'k'
        elif i and is_v(out[i - 1]) and is_v(nxt):
            p['c'] = {'w': 'β', 'r': 'ɾ'}.get(c, c)
    return out


def assimilate(P, register, notes):
    # g, b, d take the voice of the next sound; n and m its place
    for i in range(len(P) - 2, -1, -1):
        a, b = P[i].get('c'), P[i + 1].get('c')
        if not a or not b:
            continue
        if a == 'b' and b in ('s', 't', 'tʰ'):
            a = 'p'
        elif a == 'ɡ' and b in ('s', 't'):
            a = 'k'
        elif a == 'd' and b in ('t', 's', 'p', 'k', 'kʷ', 'f', 'ɡ'):
            a = {'kʷ': 'k'}.get(b, b)
        elif a == 'ɡ' and b == 'n':
            a = 'ŋ'
        elif a in 'nm' and b in VELAR:
            a = 'ŋ'
        elif a == 'n' and b in LABIAL:
            a = 'm'
        elif a == 'm' and b == 'd':
            a = 'n'
        P[i]['c'] = a
    if len(P) > 1 and P[0].get('c') == 'ŋ':  # Gnaeus
        P = P[1:]
    out = []
    for i, p in enumerate(P):
        nxt = P[i + 1].get('c') if i + 1 < len(P) else None
        if p.get('c') == 'n' and nxt in ('s', 'f') and out and is_v(out[-1]):
            v = out[-1]
            if not v['long']:
                notes.append(('hidden-long', 'vowel before ns or nf is long; mark it'))
            v['long'] = True
            v['nasal'] = register == 'formal' or nxt == 'f'
            continue
        if p.get('c') == 'm' and i == len(P) - 1 and out and is_v(out[-1]):
            out[-1].update(nasal=True, final_m=True, long=register == 'formal')
            continue
        out.append(p)
    for a, b in zip(out, out[1:]):
        if a.get('c') and a.get('c') == b.get('c'):
            a['gem'] = b['gem'] = True
    return out


def syllabify(P):
    nuc = [i for i, p in enumerate(P) if is_v(p)]
    if not nuc:
        return [P] if P else []
    cuts = [0]
    for a, b in zip(nuc, nuc[1:]):
        k = b - a - 1
        if k == 0:
            cut = b
        elif k == 1:
            cut = b - 1
        else:
            x, y = P[b - 2]['c'], P[b - 1]['c']
            cluster = y in ('l', 'r') and (x in STOPS or x == 'f') and not (y == 'l' and x in ('t', 'd', 'tʰ'))
            cut = b - 2 if cluster else b - 1
        cuts.append(cut)
    return [P[a:b] for a, b in zip(cuts, cuts[1:] + [len(P)])]


def heavy(s):
    return not is_v(s[-1]) or s[-1]['long']


def stress(S, word):
    n = len(S)
    for i, s in enumerate(S):
        if any(p.get('acute') for p in s):
            return i
    if n < 2:
        return 0
    if word in FINAL_STRESS or (word.endswith('fit') and FACIO.match(plain(word))):
        return n - 1
    if n == 2 or heavy(S[-2]) or (FACIO.match(plain(word)) and re.search('faci[st]$', word)):
        return n - 2
    return n - 3


def do_word(raw, register, notes):
    w = nfc(raw)
    if register == 'everyday':
        for a, b in POPULAR:
            w = nfc(re.sub(a, b, w))
        if w in SHORT_O:
            w = w[:-1] + 'o'
    P = parse(w, notes)
    if register == 'everyday':
        P = everyday(P, plain(w))
    P = assimilate(P, register, notes)
    S = syllabify(P)
    return dict(text=raw, key=nfc(raw), syl=S, main=stress(S, w) if S else 0, second=None, joined=False)


def link(words, register):
    """Elision and est after a vowel, inside one phrase."""
    out = []
    for w in words:
        if not out or not out[-1]['syl'] or not w['syl']:
            out.append(w)
            continue
        prev = out[-1]
        last, first = prev['syl'][-1], w['syl'][0]
        end = last[-1]
        starts_v = is_v(first[0]) or (first[0].get('c') == 'h')
        if is_v(end) and w['key'] in ('est', 'es'):  # missum est = missumst
            last.extend(first[1:])
            prev['text'] += ' ' + w['text']
            continue
        if is_v(end) and starts_v and len(prev['syl']) > 1:
            strong = end['long'] or end['nasal']
            if strong and register == 'formal':
                end['long'] = len(end['v']) > 1
            else:
                prev['syl'].pop()
                w['syl'][0] = last[:-1] + (first[1:] if first[0].get('c') == 'h' and last[:-1] else first)
                w['joined'] = True
                if prev['main'] >= len(prev['syl']):
                    prev['main'] = len(prev['syl']) - 1
        if prev['key'] == 'hoc' and starts_v:  # hocc habet
            last[-1]['gem'] = True
            last.append(C('k', gem=True))
        if prev['key'] == 'in' and first[0].get('c') in LABIAL | VELAR:
            last[-1]['c'] = 'm' if first[0]['c'] in LABIAL else 'ŋ'
        out.append(w)
    for i, w in enumerate(out):
        if w['key'] in PROCLITIC and i + 1 < len(out) and len(w['syl']) == 1:
            w['main'] = None
    return out


MS = {'short': 60, 'short-stressed': 80, 'long': 125, 'long-stressed': 165, 'diphthong': 150, 'stop': 75, 'geminate-half': 75, 'fricative': 90,
      'sonorant': 60, 'glide': 50, 'tap': 25, 'h': 40}


def realise(w, last_in_phrase, vowels, rate):
    """Allophones, flags and durations."""
    flat = [p for s in w['syl'] for p in s]
    k, out = -1, []
    for si, s in enumerate(w['syl']):
        main, second = si == w['main'], si == w['second']
        segs = []
        for p in s:
            k += 1
            nxt = flat[k + 1] if k + 1 < len(flat) else None
            f = dict(syllable=si, stressed=main, secondary=second, nasal=False, long=False, geminate=bool(p.get('gem')))
            if is_v(p):
                v = p['v']
                if v in DIPH:
                    ipa, cls = DIPH[v], 'diphthong'
                    f['long'] = True
                else:
                    if v == 'ɛ':
                        ipa = 'ɛ'
                    elif p['long'] and not p.get('final_m'):
                        ipa = LONG[vowels][v]
                    elif is_v(nxt):  # closer before another vowel
                        ipa = 'i' if v == 'e' and p.get('raise') else v
                    else:
                        ipa = SHORT[vowels][v]
                    if p['nasal']:
                        ipa += NASAL
                    if p['long']:
                        ipa += 'ː'
                    f.update(long=p['long'], nasal=p['nasal'])
                    cls = ('long' if p['long'] else 'short') + ('-stressed' if main else '')
                kind = 'vowel'
            else:
                c = ipa = p['c']
                kind = 'consonant'
                f['nasal'] = c in 'mnŋ'
                if c == 'l' and not p.get('gem') and not (is_v(nxt) and nxt['v'][0] in 'eiyɛ'):
                    ipa = 'ɫ'
                cls = ('geminate-half' if p.get('gem') else 'stop' if c in STOPS else 'fricative' if c in 'fszβ' else 'glide' if c in 'jw'
                       else 'tap' if c == 'ɾ' else 'h' if c == 'h' else 'sonorant')
            ms = MS[cls] * rate
            if last_in_phrase and si == len(w['syl']) - 1 and kind == 'vowel':
                ms *= 1.3
            segs.append(dict(ipa=ipa, kind=kind, **f, duration_class=cls, ms=round(ms)))
        out.append(segs)
    return out


def tune(end, words):
    """Pitch plan of a phrase: (share of its length, semitones from the speaker's middle). Assumed, see the spec."""
    keys = [w['key'] for w in words]
    if end == '?':
        if keys and keys[0] in QUESTION:
            return 'question-word', [(0, 5), (.3, 3), (1, -4)]
        return 'question-yes-no', [(0, 1), (.7, 0), (1, 5)]
    if end == '!':
        return 'command-or-shout', [(0, 3), (.25, 6), (1, -4)]
    if end in (',', ':', ';'):
        return 'goes-on', [(0, 2), (.7, 0), (1, 2)]
    return 'statement', [(0, 3), (.7, 0), (1, -5)]


WORD = re.compile(r"[^\W\d_](?:[^\W\d_]|[\u0300-\u036f])*")


def phrases(text):
    """[(words, end mark)]"""
    for m in re.finditer(r'([^.,;:!?—–]+)([.,;:!?—–]*)', unicodedata.normalize('NFC', text)):
        words = WORD.findall(m[1])
        if words:
            yield words, next((c for c in '?!.;:,' if c in m[2]), ',' if m[2] else '.')


def transcribe(text, register='formal', vowels='allen', link_words=True):
    if register not in ('formal', 'everyday'):
        raise ValueError('register must be formal or everyday')
    out = []
    for raws, end in phrases(text):
        words = [do_word(r, register, []) for r in raws]
        if link_words:
            words = link(words, register)
        words = [w for w in words if w['syl']]
        name, points = tune(end, words)
        res = []
        for i, w in enumerate(words):
            if w['main'] is not None and w['main'] >= 2:
                w['second'] = 0
            if register == 'everyday':
                for si, s in enumerate(w['syl']):
                    if is_v(s[-1]) and s[-1]['v'] == 'e' and si != w['main']:
                        s[-1]['raise'] = True
            S = realise(w, i == len(words) - 1, vowels, 1.2 if register == 'formal' else 1.0)
            syl = [('ˈ' if j == w['main'] else 'ˌ' if j == w['second'] else '') + ''.join(g['ipa'] for g in s) for j, s in enumerate(S)]
            res.append(dict(text=w['text'], ipa=''.join(syl), syllables=syl, stress=w['main'], joined_to_previous=w['joined'],
                            segments=[g for s in S for g in s]))
        ipa = ''.join(('‿' if w['joined_to_previous'] else ' ' if i else '') + w['ipa'] for i, w in enumerate(res))
        out.append(dict(ipa=ipa, end=end, tune=name, pitch=points, words=res))
    return dict(text=text, register=register, vowels=vowels, ipa=' | '.join(p['ipa'] for p in out), phrases=out, warnings=check(text))


def check(text):
    """Doubtful input: [{word, code, message}]"""
    out = []
    def add(w, code, msg):
        out.append(dict(word=w, code=code, message=msg))
    for ch in sorted(set(re.sub(r"[\s.,;:!?—–\-()\"'“”‘’]", '', re.sub(WORD, '', unicodedata.normalize('NFC', text))))):
        add(ch, 'unknown', 'not a letter; left out')
    for raws, _ in phrases(text):
        for raw in raws:
            notes = []
            P = parse(nfc(raw), notes)
            assimilate(P, 'formal', notes)
            for code, msg in dict(notes).items():
                add(raw, code, msg)
            w, b = nfc(raw), plain(raw)
            count = sum(is_v(p) for p in P)
            marked = MACRON in unicodedata.normalize('NFD', w)
            if 'j' in b:
                add(raw, 'j', 'j read as consonant i')
            if re.search('n(ct|x)', b) and not re.search('[āēīōūȳ]n(ct|x)', w):
                add(raw, 'hidden-long', 'vowel before nct or nx is often long (sānctus, iūnxī); check a dictionary')
            if re.search('[āēīōū]gn', w):
                add(raw, 'long-before-gn', 'vowel before gn is long only in some words (rēgnum), not in magnus, pugna, signum')
            if count > 1 and b not in FINAL_SHORT:
                if re.search('[oiu]$', w):
                    add(raw, 'final-vowel', f'final -{w[-1]} is usually long; mark it, or ignore this')
                elif re.search('(os|es|as)$', w):
                    add(raw, 'final-vowel', f'final -{w[-2:]} is usually long; check')
                elif w.endswith('a') and not marked:
                    add(raw, 'final-vowel', 'final -a is long in the ablative and in commands (pugnā, iugulā); check')
            if b.endswith('que') and b not in NOT_QUE:
                add(raw, 'enclitic', '-que taken as "and"; stress follows the whole word (ármaque, virúmque)')
            elif count > 2 and re.search('(ne|ve)$', w):
                add(raw, 'enclitic', 'may end in the enclitic -ne or -ve; stress follows the whole word')
    return out


def main():
    a = argparse.ArgumentParser(description='Latin with macrons to phonemes, Rome about AD 95')
    a.add_argument('text')
    a.add_argument('--register', choices=['formal', 'everyday'], default='formal')
    a.add_argument('--format', choices=['ipa', 'segments', 'json'], default='ipa')
    a.add_argument('--vowels', choices=['allen', 'calabrese'], default='allen')
    a.add_argument('--no-link', action='store_true', help='no elision between words')
    o = a.parse_args()
    r = transcribe(o.text, o.register, o.vowels, not o.no_link)
    if o.format == 'json':
        print(json.dumps(r, ensure_ascii=False, indent=1))
        return
    if o.format == 'ipa':
        print(r['ipa'])
    else:
        for p in r['phrases']:
            print(f"# {p['ipa']}  ({p['tune']})")
            for w in p['words']:
                print(f"{w['text']}\t{'.'.join(w['syllables'])}")
                for g in w['segments']:
                    flags = [k for k in ('long', 'nasal', 'geminate', 'stressed', 'secondary') if g[k]]
                    print(f"  {g['ipa']}\t{g['duration_class']}\t{g['ms']} ms\t{' '.join(flags)}")
    for w in r['warnings']:
        print(f"check {w['word']}: {w['message']}", file=sys.stderr)


if __name__ == '__main__':
    main()
