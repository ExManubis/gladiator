#!/usr/bin/env python3
"""Expected results worked out by hand from the rules in docs/voice-sounds.md. Run: python3 tools/voice/test_latin.py"""
import unicodedata
import unittest
import latin


def nfd(s):  # the tool writes a nasal vowel as letter + tilde
    return unicodedata.normalize('NFD', s)

# input, formal, everyday, why
WORDS = [
    ('gladiātor', 'ˌɡɫadiˈaːtɔr', 'ˌɡɫadiˈaːtɔr', 'long penult; i before a vowel closer; l dark before a'),
    ('pugnāte', 'pʊŋˈnaːtɛ', 'pʊŋˈnaːtɛ', 'gn = ŋn'),
    ('cōnsistite', 'kõːˈsɪstɪtɛ', 'koːˈsɪstɪtɛ', 'n lost before s; light penult'),
    ('iugulā', 'ˈjʊɡʊɫaː', 'ˈjʊɡʊɫaː', 'first i consonant'),
    ('habet', 'ˈhabɛt', 'ˈabɛt', 'h'),
    ('missum', 'ˈmɪssʊ̃ː', 'ˈmɪssʊ̃', 'final -m'),
    ('mitte', 'ˈmɪttɛ', 'ˈmɪttɛ', 'double t'),
    ('cuius', 'ˈkʊjjʊs', 'ˈkʊjjʊs', 'i between vowels double'),
    ('eius', 'ˈɛjjʊs', 'ˈɛjjʊs', 'same'),
    ('māior', 'ˈmajjɔr', 'ˈmajjɔr', 'macron marks the syllable'),
    ('magnus', 'ˈmaŋnʊs', 'ˈmaŋnʊs', 'short a'),
    ('philosophus', 'pʰɪˈɫɔsɔpʰʊs', 'pɪˈɫɔsɔpʊs', 'aspirates'),
    ('quīnque', 'ˈkʷiːŋkʷɛ', 'ˈkʷiːŋkʷɛ', 'qu one consonant, n velar'),
    ('volūptās', 'wɔˈɫuːptaːs', 'wɔˈɫuːptaːs', 'initial v stays w'),
    ('tenebrae', 'ˈtɛnɛbrae̯', 'ˈtɛnɛbrɛː', 'br starts a syllable, so the penult is light'),
    ('īnsula', 'ˈĩːsʊɫa', 'ˈiːsʊɫa', 'ns'),
    ('Caesar', 'ˈkae̯sar', 'ˈkɛːsar', 'ae'),
    ('populus', 'ˈpɔpʊɫʊs', 'ˈpɔpʊɫʊs', 'light penult'),
    ('pōpulus', 'ˈpoːpʊɫʊs', 'ˈpoːpʊɫʊs', 'poplar tree'),
    ('scūtum', 'ˈskuːtʊ̃ː', 'ˈskuːtʊ̃', ''),
    ('gladius', 'ˈɡɫadiʊs', 'ˈɡɫadiʊs', ''),
    ('gladiī', 'ˈɡɫadiiː', 'ˈɡɫadiiː', 'i then long i'),
    ('rētiārius', 'ˌreːtiˈaːriʊs', 'ˌreːtiˈaːɾiʊs', 'tap'),
    ('secūtor', 'sɛˈkuːtɔr', 'sɛˈkuːtɔr', ''),
    ('murmillō', 'mʊrˈmɪlloː', 'mʊrˈmɪlloː', 'll clear'),
    ('Thraex', 'ˈtʰrae̯ks', 'ˈtrɛːks', 'x = ks'),
    ('hoplomachus', 'hɔˈpɫɔmakʰʊs', 'ɔˈpɫɔmakʊs', 'pl starts a syllable; light penult'),
    ('lanista', 'ɫaˈnɪsta', 'ɫaˈnɪsta', 'closed penult'),
    ('harēna', 'haˈreːna', 'aˈɾeːna', ''),
    ('imperātor', 'ˌɪmpɛˈraːtɔr', 'ˌɪmpɛˈɾaːtɔr', ''),
    ('spectātōrēs', 'ˌspɛktaːˈtoːreːs', 'ˌspɛktaːˈtoːɾeːs', ''),
    ('salvē', 'ˈsaɫweː', 'ˈsaɫweː', 'l dark before a consonant; v after l stays'),
    ('avē', 'ˈaweː', 'ˈaβeː', 'v between vowels'),
    ('vīvat', 'ˈwiːwat', 'ˈwiːβat', ''),
    ('victor', 'ˈwɪktɔr', 'ˈwɪktɔr', ''),
    ('sanguis', 'ˈsaŋɡʷɪs', 'ˈsaŋɡʷɪs', 'gu after n'),
    ('sānctus', 'ˈsaːŋktʊs', 'ˈsaːŋktʊs', ''),
    ('suāvis', 'ˈswaːwɪs', 'ˈswaːβɪs', 'su = sw'),
    ('suās', 'ˈsuaːs', 'ˈsuaːs', 'here u is a vowel'),
    ('urbs', 'ˈʊrps', 'ˈʊrps', 'bs = ps'),
    ('obtineō', 'ɔpˈtɪneoː', 'ɔpˈtɪnioː', 'bt = pt; e before a vowel'),
    ('adsum', 'ˈassʊ̃ː', 'ˈassʊ̃', 'ds = ss'),
    ('inpellō', 'ɪmˈpɛlloː', 'ɪmˈpɛlloː', 'n before p'),
    ('eundem', 'eˈʊndɛ̃ː', 'iˈʊndɛ̃', 'e, u are two syllables'),
    ('mihi', 'ˈmɪhɪ', 'ˈmiː', 'mī'),
    ('nihil', 'ˈnɪhɪɫ', 'ˈniːɫ', 'nīl'),
    ('equus', 'ˈɛkʷʊs', 'ˈɛkʊs', 'ecus'),
    ('aurum', 'ˈau̯rʊ̃ː', 'ˈau̯ɾʊ̃', 'au stays; r between vowels'),
    ('plaustrum', 'ˈpɫau̯strʊ̃ː', 'ˈpɫoːstrʊ̃', 'Suetonius'),
    ('calidus', 'ˈkalɪdʊs', 'ˈkaɫdʊs', 'Quintilian'),
    ('poena', 'ˈpoe̯na', 'ˈpeːna', 'oe'),
    ('poēta', 'poˈeːta', 'poˈeːta', 'macron splits the pair'),
    ('āër', 'ˈaːɛr', 'ˈaːɛr', 'diaeresis'),
    ('Gāius', 'ˈɡaːiʊs', 'ˈɡaːiʊs', 'three syllables'),
    ('Pompēiī', 'pɔmˈpɛjjiː', 'pɔmˈpɛjjiː', ''),
    ('Trāiānus', 'trajˈjaːnʊs', 'trajˈjaːnʊs', ''),
    ('coniungō', 'kɔnˈjʊŋɡoː', 'kɔnˈjʊŋɡoː', 'i after a prefix'),
    ('iniūria', 'ɪnˈjuːria', 'ɪnˈjuːɾia', ''),
    ('prōiēcit', 'proːˈjeːkɪt', 'proːˈjeːkɪt', 'prefix keeps its long vowel'),
    ('adiciō', 'adˈjɪkioː', 'adˈjɪkioː', 'hidden j'),
    ('rēiciō', 'rɛjˈjɪkioː', 'rɛjˈjɪkioː', 'read as rejjiciō: four syllables, light penult'),
    ('huic', 'ˈhʊi̯k', 'ˈʊi̯k', 'ui one syllable here'),
    ('fuit', 'ˈfuɪt', 'ˈfuɪt', 'and two here'),
    ('deus', 'ˈdeʊs', 'ˈdeʊs', 'eu two syllables; stressed e stays'),
    ('heu', 'ˈhɛu̯', 'ˈɛu̯', ''),
    ('triumphe', 'triˈʊmpʰɛ', 'triˈʊmpɛ', 'closed penult'),
    ('iō', 'ˈioː', 'ˈioː', 'i is a vowel'),
    ('Samnīs', 'samˈniːs', 'samˈniːs', 'lost ending keeps final stress'),
    ('illīc', 'ɪlˈliːk', 'ɪlˈliːk', 'same'),
    ('calefacit', 'ˌkalɛˈfakɪt', 'ˌkalɛˈfakɪt', 'loose compound'),
    ('Valérī', 'waˈlɛriː', 'waˈlɛɾiː', 'acute forces stress'),
    ('bonaque', 'ˈbɔnakʷɛ', 'ˈbɔnakʷɛ', 'enclitic with a light syllable before it'),
    ('bonāque', 'bɔˈnaːkʷɛ', 'bɔˈnaːkʷɛ', 'and with a heavy one'),
    ('volō', 'ˈwɔɫoː', 'ˈwɔɫɔ', 'short -o'),
    ('Gnaeus', 'ˈnae̯ʊs', 'ˈnɛːʊs', 'gn at the start = n'),
    ('Zephyrus', 'ˈzɛpʰʏrʊs', 'ˈzɛpɪɾʊs', 'z and y'),
    ('cōnfodit', 'ˈkõːfɔdɪt', 'ˈkõːfɔdɪt', 'nf'),
    # phrases
    ('Tollite scūta!', 'ˈtɔllɪtɛ ˈskuːta', 'ˈtɔllɪtɛ ˈskuːta', ''),
    ('arma virumque', 'ˈarma wɪˈrʊŋkʷɛ', 'ˈarma wɪˈɾʊŋkʷɛ', 'm before qu'),
    ('missum est', 'ˈmɪssʊ̃ːst', 'ˈmɪssʊ̃st', 'est loses e'),
    ('multum ille', 'ˈmʊɫtʊ̃ ˈɪllɛ', 'ˈmʊɫ‿ˈtɪllɛ', 'm darkened, not cut (Quintilian)'),
    ('ille habet', 'ˈɪl‿ˈlabɛt', 'ˈɪl‿ˈlabɛt', 'short vowel dropped, also over h; ll stays clear'),
    ('tū es', 'ˈtuːs', 'ˈtuːs', 'es after a vowel'),
    ('hoc habet', 'ˈhɔkk ˈhabɛt', 'ˈɔkk ˈabɛt', 'hoc has a double k before a vowel'),
    ('in campō', 'ɪŋ ˈkampoː', 'ɪŋ ˈkampoː', 'in is weak and takes the place of c'),
    ('Eleuther', 'ɛˈlɛu̯tʰɛr', 'ɛˈlɛu̯tɛr', 'eu is one sound in a Greek name'),
    ('Avē, imperātor', 'ˈaweː | ˌɪmpɛˈraːtɔr', 'ˈaβeː | ˌɪmpɛˈɾaːtɔr', 'no elision over a pause'),
]


class Words(unittest.TestCase):
    def test_words(self):
        for text, formal, everyday, why in WORDS:
            for reg, want in (('formal', formal), ('everyday', everyday)):
                with self.subTest(text=text, register=reg, why=why):
                    self.assertEqual(latin.transcribe(text, reg)['ipa'], nfd(want))

    def test_enough(self):
        self.assertGreaterEqual(len({w[0] for w in WORDS}), 60)


class Rest(unittest.TestCase):
    def codes(self, text):
        return {(w['word'], w['code']) for w in latin.check(text)}

    def test_flags(self):
        w = latin.transcribe('mittam')['phrases'][0]['words'][0]
        s = w['segments']
        self.assertEqual([g['ipa'] for g in s], ['m', 'ɪ', 't', 't', nfd('ãː')])
        self.assertEqual([g['geminate'] for g in s], [False, False, True, True, False])
        self.assertEqual([g['stressed'] for g in s], [True, True, True, False, False])
        self.assertTrue(s[4]['long'] and s[4]['nasal'])
        self.assertEqual(w['syllables'], ['ˈmɪt', nfd('tãː')])

    def test_long_lasts_longer(self):
        a, b = (latin.transcribe(t)['phrases'][0]['words'][0]['segments'][1]['ms'] for t in ('populus', 'pōpulus'))
        self.assertGreater(b, 1.7 * a)

    def test_calabrese(self):
        self.assertEqual(latin.transcribe('scūtum rētis', vowels='calabrese')['ipa'], nfd('ˈskuːtũː ˈrɛːtis'))

    def test_no_link(self):
        self.assertEqual(latin.transcribe('missum est', link_words=False)['ipa'], 'ˈmɪssʊ̃ː ˈɛst')

    def test_spelling_is_free(self):
        for a, b in (('juvō', 'iuvō'), ('Cæsar', 'Caesar'), ('pŏpŭlus', 'populus'), ('uir', 'vir'), ('a\u0304ra', 'āra'), ('coniunx', 'conjunx')):
            self.assertEqual(latin.transcribe(a)['ipa'], latin.transcribe(b)['ipa'])

    def test_tunes(self):
        for t, want in (('Pugnāte!', 'command-or-shout'), ('Habet.', 'statement'), ('Quis vīcit?', 'question-word'), ('Vīvitne?', 'question-yes-no'), ('Avē, Caesar', 'goes-on')):
            self.assertEqual(latin.transcribe(t)['phrases'][0]['tune'], want)

    def test_check(self):
        for text, want in (('gladio', 'final-vowel'), ('pugna', 'final-vowel'), ('gladios', 'final-vowel'), ('wotan', 'unknown'), ('3', 'unknown'),
                           ('uir', 'u-for-v'), ('jam', 'j'), ('consul', 'hidden-long'), ('sanctus', 'hidden-long'), ('māgnus', 'long-before-gn'),
                           ('virumque', 'enclitic'), ('coniungō', 'i-consonant'), ('adiciō', 'hidden-j'), ('māior', 'macron-before-i')):
            self.assertIn((text, want), self.codes(text))
        for clean in ('Tollite scūta!', 'atque', 'mihi', 'habet', 'magnus'):
            self.assertEqual(self.codes(clean), set(), clean)


if __name__ == '__main__':
    unittest.main()
