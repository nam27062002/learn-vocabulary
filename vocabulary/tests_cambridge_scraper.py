"""Tests for Cambridge Dictionary HTML parser and client adapter."""
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase

from core.exceptions import ExternalServiceError
from core.http import HttpClient
from core.integrations.cambridge import CambridgeClient, parse_cambridge_word_html
from core.integrations.ports import CambridgeWordData

SAMPLE_CAMBRIDGE_HTML = b"""
<html>
<head><meta charset="utf-8"></head>
<body>
<div class="entry-body__el">
  <div class="pos-header dpos-h">
    <span class="pos dpos">adjective</span>
    <span class="epp-xref dxref C2">C2</span>
    <span class="uk dpron-i">
      <span class="region dreg">uk</span>
      <span class="pron dpron">/<span class="ipa dipa lpr-2 lc-3">r\xc9\xaa\xcb\x88z\xc9\xaal.i.\xc9\x99nt</span>/</span>
    </span>
    <span class="us dpron-i">
      <span class="region dreg">us</span>
      <span class="pron dpron">/<span class="ipa dipa lpr-2 lc-3">r\xc9\xaa\xcb\x88z\xc9\xaal.j\xc9\x99nt</span>/</span>
    </span>
  </div>
  <div class="def-block ddef_block">
    <div class="def ddef_d db">able to be happy, successful, etc. again after something difficult or bad has happened: </div>
    <div class="examp dexamp">
      <span class="eg deg">She's a resilient girl - she won't be unhappy for long.</span>
    </div>
  </div>
</div>
<amp-audio id="audio1"><source src="/media/english/uk_pron/u/ukr/ukres/ukresid009.mp3" type="audio/mpeg"></amp-audio>
<amp-audio id="audio2"><source src="/media/english/us_pron/r/res/resil/resilient.mp3" type="audio/mpeg"></amp-audio>
</body>
</html>
"""

SAMPLE_CAMBRIDGE_HTML_NO_CEFR = b"""
<html><body>
<div class="entry-body__el">
  <div class="pos-header dpos-h">
    <span class="pos dpos">noun</span>
    <span class="uk dpron-i"><span class="ipa dipa">serendipity</span></span>
  </div>
  <div class="def-block ddef_block">
    <div class="def ddef_d db">the fact of finding interesting things by chance: </div>
  </div>
</div>
</body></html>
"""

SAMPLE_CAMBRIDGE_HTML_EMPTY = b"<html><body><div>No dictionary entry found</div></body></html>"


class CambridgeParserTest(SimpleTestCase):
    def test_parse_word_data_full(self):
        result = parse_cambridge_word_html(SAMPLE_CAMBRIDGE_HTML, 'resilient')
        self.assertIsNotNone(result)
        self.assertEqual(result.word, 'resilient')
        self.assertEqual(result.phonetic_uk, '/rɪˈzɪl.i.ənt/')
        self.assertEqual(result.phonetic_us, '/rɪˈzɪl.jənt/')
        self.assertEqual(result.part_of_speech, 'adjective')
        self.assertEqual(result.cefr_level, 'C2')
        self.assertIn('able to be happy', result.definition_en)
        self.assertIn('resilient girl', result.example_en)
        self.assertEqual(result.source, 'cambridge')
        self.assertIn('/uk_pron/', result.audio_uk)
        self.assertIn('/us_pron/', result.audio_us)

    def test_parse_word_data_no_cefr(self):
        result = parse_cambridge_word_html(SAMPLE_CAMBRIDGE_HTML_NO_CEFR, 'serendipity')
        self.assertIsNotNone(result)
        self.assertEqual(result.cefr_level, '')
        self.assertEqual(result.part_of_speech, 'noun')

    def test_parse_word_data_empty_page(self):
        self.assertIsNone(parse_cambridge_word_html(SAMPLE_CAMBRIDGE_HTML_EMPTY, 'xyznotaword'))

    def test_parse_word_data_strips_trailing_colon(self):
        result = parse_cambridge_word_html(SAMPLE_CAMBRIDGE_HTML, 'resilient')
        self.assertFalse(result.definition_en.endswith(':'))
        self.assertFalse(result.definition_en.endswith(': '))


class CambridgeFetchWordDataTest(SimpleTestCase):
    @patch('core.integrations.cambridge.cache')
    def test_fetch_word_data_success(self, mock_cache):
        mock_cache.get.return_value = None
        http = MagicMock(spec=HttpClient)
        resp = MagicMock()
        resp.content = SAMPLE_CAMBRIDGE_HTML
        http.get.return_value = resp

        client = CambridgeClient(http_client=http, request_delay=0, sleep_fn=lambda _: None)
        result = client.fetch_word_data('resilient')

        self.assertIsNotNone(result)
        self.assertEqual(result.word, 'resilient')
        mock_cache.set.assert_called_once()

    @patch('core.integrations.cambridge.cache')
    def test_fetch_word_data_cache_hit(self, mock_cache):
        mock_cache.get.return_value = CambridgeWordData(
            word='resilient', phonetic_uk='/rɪˈzɪl.i.ənt/', definition_en='able to recover'
        )
        client = CambridgeClient(http_client=MagicMock(spec=HttpClient), request_delay=0)
        result = client.fetch_word_data('resilient')
        self.assertEqual(result.phonetic_uk, '/rɪˈzɪl.i.ənt/')

    @patch('core.integrations.cambridge.cache')
    def test_fetch_word_data_network_error(self, mock_cache):
        mock_cache.get.return_value = None
        http = MagicMock(spec=HttpClient)
        http.get.side_effect = ExternalServiceError('timeout')
        client = CambridgeClient(http_client=http, request_delay=0, sleep_fn=lambda _: None)
        self.assertIsNone(client.fetch_word_data('resilient'))
