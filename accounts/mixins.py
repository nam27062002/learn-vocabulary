"""Form field class mixin for accounts forms using design-system classes."""


class TailwindFormMixin:
    """Applies consistent design-system classes to Django form widgets."""

    WIDGET_STYLES = {
        'TextInput': 'input',
        'EmailInput': 'input',
        'PasswordInput': 'input',
        'CheckboxInput': '',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.apply_styles()

    def apply_styles(self):
        for _field_name, field in self.fields.items():
            widget_type = field.widget.__class__.__name__
            new_class = self.WIDGET_STYLES.get(widget_type, '')
            if not new_class:
                continue
            existing = field.widget.attrs.get('class', '')
            field.widget.attrs['class'] = f'{existing} {new_class}'.strip()
