"""Characterization tests for vocabulary pages, CRUD APIs, curation, and enrichment."""
import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from vocabulary.models import BlacklistFlashcard, Deck, Definition, FavoriteFlashcard, Flashcard

User = get_user_model()


class VocabularyAPICharacterizationTest(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.user = User.objects.create(email='vocab_api@example.com')
        cls.other_user = User.objects.create(email='vocab_other@example.com')

    def setUp(self):
        self.client.force_login(self.user)
        self.deck = Deck.objects.create(user=self.user, name='General')
        self.card = Flashcard.objects.create(
            user=self.user,
            deck=self.deck,
            word='serendipity',
            phonetic='/ˌser.ənˈdɪp.ə.ti/',
            part_of_speech='noun',
            cefr_level='C2',
        )
        Definition.objects.create(
            flashcard=self.card,
            english_definition='Finding good things by chance',
            vietnamese_definition='Sự tình cờ may mắn',
        )
        self.other_deck = Deck.objects.create(user=self.other_user, name='Private')
        self.other_card = Flashcard.objects.create(
            user=self.other_user, deck=self.other_deck, word='clandestine'
        )

    def test_deck_crud_and_ownership(self):
        # Create deck
        resp = self.client.post(
            reverse('create_deck_api'),
            data=json.dumps({'name': 'IELTS'}),
            content_type='application/json',
        )
        self.assertEqual(resp.status_code, 200)
        new_deck_id = resp.json()['deck']['id']

        # Duplicate name rejected with 409
        dup = self.client.post(
            reverse('create_deck_api'),
            data=json.dumps({'name': 'ielts'}),
            content_type='application/json',
        )
        self.assertEqual(dup.status_code, 409)

        # List decks only includes owner's decks
        listed = self.client.get(reverse('api_list_decks')).json()['decks']
        names = {d['name'] for d in listed}
        self.assertEqual(names, {'General', 'IELTS'})

        # Rename deck
        rename = self.client.post(
            reverse('api_update_deck_name'),
            data=json.dumps({'deck_id': new_deck_id, 'name': 'IELTS Academic'}),
            content_type='application/json',
        )
        self.assertEqual(rename.status_code, 200)
        self.assertEqual(rename.json()['deck']['name'], 'IELTS Academic')

        # Cannot rename other user's deck
        forbidden = self.client.post(
            reverse('api_update_deck_name'),
            data=json.dumps({'deck_id': self.other_deck.id, 'name': 'Hacked'}),
            content_type='application/json',
        )
        self.assertEqual(forbidden.status_code, 404)

        # Delete deck via AJAX
        deleted = self.client.post(
            reverse('delete_deck', kwargs={'deck_id': new_deck_id}),
            HTTP_X_REQUESTED_WITH='XMLHttpRequest',
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertFalse(Deck.objects.filter(id=new_deck_id).exists())

    def test_pages_render_for_authenticated_user(self):
        for name, kwargs in [
            ('deck_list', {}),
            ('deck_detail', {'deck_id': self.deck.id}),
            ('add_flashcard', {}),
            ('favorites', {}),
            ('blacklist', {}),
        ]:
            with self.subTest(page=name):
                resp = self.client.get(reverse(name, kwargs=kwargs))
                self.assertEqual(resp.status_code, 200)

    def test_flashcard_search_autocomplete_and_delete(self):
        search = self.client.get(reverse('api_search_word_in_decks'), {'word': 'seren'})
        self.assertEqual(search.status_code, 200)
        body = search.json()
        self.assertTrue(body['found'])
        self.assertEqual(body['total_matches'], 1)

        suggest = self.client.get(reverse('api_get_word_suggestions'), {'partial': 'se'})
        self.assertEqual(suggest.status_code, 200)
        self.assertEqual(len(suggest.json()['suggestions']), 1)

        # Cannot delete other user's flashcard
        denied = self.client.post(
            reverse('delete_flashcard'),
            data=json.dumps({'id': self.other_card.id}),
            content_type='application/json',
        )
        self.assertFalse(denied.json()['success'])
        self.assertTrue(Flashcard.objects.filter(id=self.other_card.id).exists())

        # Delete own card
        ok = self.client.post(
            reverse('delete_flashcard'),
            data=json.dumps({'id': self.card.id}),
            content_type='application/json',
        )
        self.assertTrue(ok.json()['success'])
        self.assertFalse(Flashcard.objects.filter(id=self.card.id).exists())

    def test_favorites_and_blacklist_lifecycle(self):
        # Toggle favorite on/off
        on = self.client.post(
            reverse('api_toggle_favorite'),
            data=json.dumps({'card_id': self.card.id}),
            content_type='application/json',
        ).json()
        self.assertTrue(on['is_favorited'])
        self.assertEqual(on['favorites_count'], 1)

        check = self.client.get(reverse('api_check_favorite_status'), {'card_ids[]': [self.card.id]}).json()
        self.assertTrue(check['favorites'][str(self.card.id)])

        count = self.client.get(reverse('api_get_favorites_count')).json()
        self.assertEqual(count['count'], 1)

        # Toggle blacklist on, query api_blacklist, bulk remove
        bl_on = self.client.post(
            reverse('api_toggle_blacklist'),
            data=json.dumps({'card_id': self.card.id}),
            content_type='application/json',
        ).json()
        self.assertTrue(bl_on['is_blacklisted'])

        bl_list = self.client.get(reverse('api_blacklist'), {'q': 'seren', 'cefr_level': 'C2'}).json()
        self.assertEqual(len(bl_list['items']), 1)
        self.assertEqual(bl_list['items'][0]['word'], 'serendipity')

        bl_all = self.client.get(reverse('api_blacklist'), {'all_ids': 'true'}).json()
        self.assertEqual(bl_all['all_ids'], [self.card.id])

        bl_del = self.client.post(
            reverse('api_blacklist'),
            data=json.dumps({'card_ids': [self.card.id]}),
            content_type='application/json',
        ).json()
        self.assertTrue(bl_del['success'])
        self.assertFalse(BlacklistFlashcard.objects.filter(user=self.user).exists())

        # Ownership check on favorite toggle
        other_fav = self.client.post(
            reverse('api_toggle_favorite'),
            data=json.dumps({'card_id': self.other_card.id}),
            content_type='application/json',
        )
        self.assertEqual(other_fav.status_code, 404)
        self.assertEqual(FavoriteFlashcard.objects.filter(user=self.other_user).count(), 0)

    def test_language_switch_and_enrichment_endpoints_mocked(self):
        lang_ok = self.client.post(
            reverse('api_set_language'),
            data=json.dumps({'language': 'vi'}),
            content_type='application/json',
        )
        self.assertEqual(lang_ok.status_code, 200)
        self.assertEqual(self.client.session['django_language'], 'vi')

        lang_bad = self.client.post(
            reverse('api_set_language'),
            data=json.dumps({'language': 'fr'}),
            content_type='application/json',
        )
        self.assertEqual(lang_bad.status_code, 400)

        with patch('vocabulary.services.enrichment_service.suggest_words', return_value=['apple', 'apply']):
            resp = self.client.get(reverse('suggest_words'), {'q': 'app'})
            self.assertEqual(resp.json(), ['apple', 'apply'])

        with patch('vocabulary.services.enrichment_service.lookup_word_details', return_value={'word': 'apple', 'definition_en': 'a fruit'}):
            resp = self.client.get(reverse('get_word_details_api'), {'word': 'apple'})
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.json()['word'], 'apple')

        with patch('vocabulary.services.enrichment_service.get_ai_word_examples', return_value=['An apple a day.']):
            resp = self.client.get(reverse('api_ai_word_examples'), {'word': 'apple'})
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.json()['sentences'], ['An apple a day.'])

        with patch('vocabulary.services.enrichment_service.generate_word_image', return_value={'image_b64': 'abc', 'provider': 'sd_webui'}):
            resp = self.client.get(reverse('api_generate_word_image'), {'word': 'apple'})
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.json()['image_b64'], 'abc')
