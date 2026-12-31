"""Management command to update CEFR levels for flashcards using domain heuristics."""
from django.core.management.base import BaseCommand
from django.db import transaction

from vocabulary.domain.cefr import CEFR_LEVELS, classify_word
from vocabulary.models import Flashcard


class Command(BaseCommand):
    help = 'Update CEFR levels for all flashcards using the domain classifier'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Preview updates without writing')
        parser.add_argument('--user-id', type=int, help='Limit update to a specific user ID')

    def handle(self, *args, **options):
        qs = Flashcard.objects.all()
        if options['user_id']:
            qs = qs.filter(user_id=options['user_id'])

        cards = list(qs)
        if not cards:
            self.stdout.write('No flashcards to update.')
            return

        counts = {lvl: 0 for lvl in CEFR_LEVELS}
        updated = 0

        for card in cards:
            level = classify_word(card.word)
            if not level:
                continue
            counts[level] += 1
            updated += 1
            if not options['dry_run']:
                card.cefr_level = level
                card.cefr_level_auto = True

        if not options['dry_run']:
            with transaction.atomic():
                Flashcard.objects.bulk_update(cards, ['cefr_level', 'cefr_level_auto'], batch_size=200)

        self.stdout.write(self.style.SUCCESS(f'Processed {updated} flashcards: {counts}'))
