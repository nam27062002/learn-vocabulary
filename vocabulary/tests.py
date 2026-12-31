from django.test import TestCase, Client
from django.contrib.auth import get_user_model
from django.urls import reverse
from .models import Flashcard, Deck
import json
from unittest.mock import patch, MagicMock

User = get_user_model()


class DuplicateCheckTestCase(TestCase):
    def setUp(self):
        """Set up test data"""
        self.client = Client()
        self.user = User.objects.create_user(
            email='testuser@example.com',
            password='testpass123'
        )
        self.deck = Deck.objects.create(
            user=self.user,
            name='Test Deck'
        )
        # Create an existing flashcard
        self.existing_flashcard = Flashcard.objects.create(
            user=self.user,
            deck=self.deck,
            word='serendipity'
        )

    def test_check_word_exists_api_existing_word(self):
        """Test that the API correctly identifies existing words"""
        self.client.login(email='testuser@example.com', password='testpass123')

        # Test with existing word (case insensitive)
        response = self.client.get(
            reverse('check_word_exists'),
            {'word': 'serendipity'}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['exists'])

        # Test with existing word in different case
        response = self.client.get(
            reverse('check_word_exists'),
            {'word': 'SERENDIPITY'}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['exists'])

    def test_check_word_exists_api_new_word(self):
        """Test that the API correctly identifies new words"""
        self.client.login(email='testuser@example.com', password='testpass123')

        # Test with non-existing word
        response = self.client.get(
            reverse('check_word_exists'),
            {'word': 'nonexistentword'}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertFalse(data['exists'])

    def test_check_word_exists_api_empty_word(self):
        """Test API behavior with empty word"""
        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(
            reverse('check_word_exists'),
            {'word': ''}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertFalse(data['exists'])

    def test_check_word_exists_api_unauthenticated(self):
        """Test that unauthenticated users cannot access the API"""
        response = self.client.get(
            reverse('check_word_exists'),
            {'word': 'test'}
        )
        # Should redirect to login page
        self.assertEqual(response.status_code, 302)

    def test_add_flashcard_page_loads(self):
        """Test that the add flashcard page loads correctly with duplicate check URL"""
        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'data-check-word-exists-url')
        self.assertContains(response, 'js/pages/add_flashcard/index.js')
        self.assertContains(response, 'add-flashcard-config')

    def test_user_isolation(self):
        """Test that duplicate checking is isolated per user"""
        # Create another user with the same word
        other_user = User.objects.create_user(
            email='otheruser@example.com',
            password='testpass123'
        )
        Deck.objects.create(
            user=other_user,
            name='Other Deck'
        )

        self.client.login(email='otheruser@example.com', password='testpass123')

        # The word 'serendipity' exists for testuser but not for otheruser
        response = self.client.get(
            reverse('check_word_exists'),
            {'word': 'serendipity'}
        )
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertFalse(data['exists'])  # Should be False for different user


class QuickAddWordsTestCase(TestCase):
    def setUp(self):
        """Set up test data"""
        self.client = Client()
        self.user = User.objects.create_user(
            email='testuser@example.com',
            password='testpass123'
        )
        self.deck = Deck.objects.create(
            user=self.user,
            name='Test Deck'
        )

    def test_quick_add_section_in_template(self):
        """Test that the quick add section is present in the add flashcard page"""
        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)

        # Check for Quick Add elements
        self.assertContains(response, 'quick-add-section')
        self.assertContains(response, 'quick-add-input')
        self.assertContains(response, 'generate-cards-btn')
        self.assertContains(response, 'Quick Add Multiple Words')
        self.assertContains(response, 'separated by | (pipe)')

    def test_quick_add_javascript_functions(self):
        """Test that the external Quick Add JS module is linked and defines its functions"""
        from pathlib import Path

        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'js/pages/add_flashcard/index.js')

        quick_add_js = (
            Path(__file__).resolve().parent.parent
            / 'static' / 'js' / 'pages' / 'add_flashcard' / 'quick-add.js'
        ).read_text(encoding='utf-8')
        for fn_name in (
            'parseQuickAddInput',
            'generateCardsFromWords',
            'createNewCardForWord',
            'showQuickAddResults',
        ):
            self.assertIn(fn_name, quick_add_js)

    def test_quick_add_styling(self):
        """Test that the page links the external Quick Add stylesheet"""
        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)

        # Quick Add CSS moved out of the template into an external stylesheet;
        # assert the stylesheet link, not inline selector text.
        self.assertContains(response, 'css/add_flashcard.css')

        # Markup classes still exist on elements (no inline CSS selector text)
        self.assertContains(response, 'quick-add-section')
        self.assertContains(response, 'generate-cards-btn')
        self.assertContains(response, 'processing-indicator')
        self.assertNotContains(response, '.quick-add-section {')

    def test_quick_add_clearing_functionality(self):
        """Test that Quick Add card-clearing functions and labels are wired"""
        from pathlib import Path

        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Replace Existing Cards?')
        self.assertContains(response, 'clear all current cards')

        quick_add_js = (
            Path(__file__).resolve().parent.parent
            / 'static' / 'js' / 'pages' / 'add_flashcard' / 'quick-add.js'
        ).read_text(encoding='utf-8')
        self.assertIn('clearAllCardsExceptFirst', quick_add_js)
        self.assertIn('showProcessingIndicator', quick_add_js)

    def test_quick_add_confirmation_dialog(self):
        """Test that confirmation dialog labels and JS hooks are present"""
        from pathlib import Path

        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('add_flashcard'))
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Yes, Replace All')

        quick_add_js = (
            Path(__file__).resolve().parent.parent
            / 'static' / 'js' / 'pages' / 'add_flashcard' / 'quick-add.js'
        ).read_text(encoding='utf-8')
        self.assertIn('Notify.confirm', quick_add_js)
        self.assertIn('confirmText', quick_add_js)
        self.assertIn('hasContent', quick_add_js)


class FlashcardUpdateTestCase(TestCase):
    def setUp(self):
        """Set up test data"""
        self.client = Client()
        self.user = User.objects.create_user(
            email='testuser@example.com',
            password='testpass123'
        )
        self.deck = Deck.objects.create(
            user=self.user,
            name='Test Deck'
        )
        self.flashcard = Flashcard.objects.create(
            user=self.user,
            deck=self.deck,
            word='testword',
            phonetic='test',
            part_of_speech='noun',
            audio_url='http://example.com/audio.mp3'
        )
        # Create a definition
        from .models import Definition
        Definition.objects.create(
            flashcard=self.flashcard,
            english_definition='Test definition',
            vietnamese_definition='Định nghĩa test'
        )

    def test_api_update_flashcard_success(self):
        """Test successful flashcard update"""
        self.client.login(email='testuser@example.com', password='testpass123')

        update_data = {
            'card_id': self.flashcard.id,
            'word': 'updatedword',
            'phonetic': 'updated',
            'part_of_speech': 'verb',
            'audio_url': 'http://example.com/updated.mp3',
            'definitions': [
                {
                    'english_definition': 'Updated definition',
                    'vietnamese_definition': 'Định nghĩa đã cập nhật'
                }
            ]
        }

        response = self.client.post(
            reverse('api_update_flashcard'),
            data=json.dumps(update_data),
            content_type='application/json',
            HTTP_X_CSRFTOKEN='test-token'
        )

        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['success'])
        self.assertEqual(data['card']['word'], 'updatedword')
        self.assertEqual(data['card']['phonetic'], 'updated')
        self.assertEqual(data['card']['audio_url'], 'http://example.com/updated.mp3')

        # Verify database was updated
        updated_card = Flashcard.objects.get(id=self.flashcard.id)
        self.assertEqual(updated_card.word, 'updatedword')
        self.assertEqual(updated_card.audio_url, 'http://example.com/updated.mp3')

    def test_api_update_flashcard_not_found(self):
        """Test updating non-existent flashcard"""
        self.client.login(email='testuser@example.com', password='testpass123')

        update_data = {
            'card_id': 99999,  # Non-existent ID
            'word': 'test',
            'definitions': [{'english_definition': 'test', 'vietnamese_definition': 'test'}]
        }

        response = self.client.post(
            reverse('api_update_flashcard'),
            data=json.dumps(update_data),
            content_type='application/json',
            HTTP_X_CSRFTOKEN='test-token'
        )

        self.assertEqual(response.status_code, 404)
        data = json.loads(response.content)
        self.assertFalse(data['success'])
        self.assertIn('not found', data['error'].lower())

    def test_api_update_flashcard_wrong_method(self):
        """Test API with wrong HTTP method"""
        self.client.login(email='testuser@example.com', password='testpass123')

        response = self.client.get(reverse('api_update_flashcard'))
        self.assertEqual(response.status_code, 405)  # Method Not Allowed

    def test_api_update_flashcard_unprefixed_route_works(self):
        """Test that the API works on the unprefixed route

        The app dropped locale-prefixed routing (USE_I18N=False), so the
        canonical URL is the one resolved by reverse('api_update_flashcard').
        """
        self.client.login(email='testuser@example.com', password='testpass123')

        update_data = {
            'card_id': self.flashcard.id,
            'word': 'updatedword',
            'definitions': [
                {
                    'english_definition': 'Updated definition',
                    'vietnamese_definition': 'Định nghĩa đã cập nhật'
                }
            ]
        }

        # Unprefixed canonical route should work
        response = self.client.post(
            reverse('api_update_flashcard'),
            data=json.dumps(update_data),
            content_type='application/json',
            HTTP_X_CSRFTOKEN='test-token'
        )

        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['success'])
        self.assertEqual(data['card']['word'], 'updatedword')

    def test_api_update_flashcard_language_prefixed_route_is_gone(self):
        """Test that the locale-prefixed route no longer exists (404)

        Locale-prefixed routing was removed (USE_I18N=False), so
        /en/api/update-flashcard/ must 404.
        """
        self.client.login(email='testuser@example.com', password='testpass123')

        update_data = {
            'card_id': self.flashcard.id,
            'word': 'updatedword',
            'definitions': [
                {
                    'english_definition': 'Updated definition',
                    'vietnamese_definition': 'Định nghĩa đã cập nhật'
                }
            ]
        }

        # Language-prefixed route was removed - should 404
        response = self.client.post(
            '/en/api/update-flashcard/',
            data=json.dumps(update_data),
            content_type='application/json',
            HTTP_X_CSRFTOKEN='test-token'
        )

        self.assertEqual(response.status_code, 404)


class VSTEPSuggestionsServiceTest(TestCase):
    def _fake_client(self, content=None, error=None):
        client = MagicMock()
        if error:
            client.chat.side_effect = error
        else:
            client.chat.return_value = content
        return client

    def test_get_vstep_suggestions_returns_words(self):
        """Test that get_vstep_suggestions returns a list of words from LLM."""
        from vocabulary.ai_service import get_vstep_suggestions
        fake = self._fake_client('["phenomenon", "substantial", "prevalent"]')
        result = get_vstep_suggestions(['hello', 'world'], llm_client=fake)
        self.assertIsInstance(result, list)
        self.assertEqual(len(result), 3)
        self.assertIn('phenomenon', result)

    def test_get_vstep_suggestions_filters_existing_words(self):
        """Test that words already in existing_words are filtered out."""
        from vocabulary.ai_service import get_vstep_suggestions
        fake = self._fake_client('["hello", "phenomenon", "world"]')
        result = get_vstep_suggestions(['hello', 'world'], llm_client=fake)
        self.assertEqual(result, ['phenomenon'])

    def test_get_vstep_suggestions_handles_llm_failure(self):
        """Test graceful handling when LLM request fails."""
        from vocabulary.ai_service import get_vstep_suggestions
        fake = self._fake_client(error=RuntimeError('Connection refused'))
        with self.assertRaises(RuntimeError):
            get_vstep_suggestions([], llm_client=fake)


class VSTEPSuggestionsViewTest(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(
            email='vstep-test@example.com',
            password='testpass123'
        )
        self.deck = Deck.objects.create(user=self.user, name='Test Deck')
        Flashcard.objects.create(user=self.user, deck=self.deck, word='hello')
        Flashcard.objects.create(user=self.user, deck=self.deck, word='world')

    def test_vstep_suggestions_requires_login(self):
        """Unauthenticated requests should be redirected."""
        response = self.client.post(reverse('api_vstep_suggestions'))
        self.assertNotEqual(response.status_code, 200)

    def test_vstep_suggestions_requires_post(self):
        """GET requests should return 405."""
        self.client.login(email='vstep-test@example.com', password='testpass123')
        response = self.client.get(reverse('api_vstep_suggestions'))
        self.assertEqual(response.status_code, 405)

    @patch('vocabulary.services.enrichment_service._vstep_suggestions')
    def test_vstep_suggestions_returns_words(self, mock_fn):
        """Successful request returns JSON with words array."""
        mock_fn.return_value = ['phenomenon', 'substantial']
        self.client.login(email='vstep-test@example.com', password='testpass123')
        response = self.client.post(reverse('api_vstep_suggestions'))
        self.assertEqual(response.status_code, 200)
        data = json.loads(response.content)
        self.assertTrue(data['success'])
        self.assertEqual(data['words'], ['phenomenon', 'substantial'])

    @patch('vocabulary.services.enrichment_service._vstep_suggestions')
    def test_vstep_suggestions_excludes_existing_words(self, mock_fn):
        """The view passes the user's existing words to the service."""
        mock_fn.return_value = ['phenomenon']
        self.client.login(email='vstep-test@example.com', password='testpass123')
        self.client.post(reverse('api_vstep_suggestions'))
        called_words = mock_fn.call_args[0][0]
        self.assertIn('hello', called_words)
        self.assertIn('world', called_words)

    @patch('vocabulary.services.enrichment_service._vstep_suggestions')
    def test_vstep_suggestions_handles_llm_error(self, mock_fn):
        """LLM failure returns error JSON."""
        mock_fn.side_effect = Exception('LLM down')
        self.client.login(email='vstep-test@example.com', password='testpass123')
        response = self.client.post(reverse('api_vstep_suggestions'))
        self.assertEqual(response.status_code, 500)
        data = json.loads(response.content)
        self.assertFalse(data['success'])
