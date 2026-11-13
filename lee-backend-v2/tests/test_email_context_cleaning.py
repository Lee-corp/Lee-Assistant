from lee_backend_v2.services.email_context.cleaning import clean_body, html_to_text


def test_clean_body_strips_english_quoted_reply():
    text = (
        "Thanks, let's meet Tuesday.\n\n"
        "On Mon, 2 Nov 2026 at 09:00, Jane Doe <jane@acme.com> wrote:\n"
        "> Can we talk next week?\n"
    )
    assert clean_body(text, 1000) == "Thanks, let's meet Tuesday."


def test_clean_body_strips_wrapped_on_wrote_header():
    text = (
        "Sounds good.\n\n"
        "On Mon, 2 Nov 2026 at 09:00, Jane Doe\n"
        "<jane@acme.com> wrote:\n"
        "> older text\n"
    )
    assert clean_body(text, 1000) == "Sounds good."


def test_clean_body_strips_french_reply_and_outlook_separator():
    fr = "Merci beaucoup.\n\nLe lun. 2 nov. 2026 à 09:00, Jane <j@a.com> a écrit :\n> salut"
    assert clean_body(fr, 1000) == "Merci beaucoup."

    outlook = "Will do.\n\n-----Original Message-----\nFrom: Jane\nSent: Monday\n"
    assert clean_body(outlook, 1000) == "Will do."


def test_clean_body_strips_signature_and_quote_lines():
    text = "Hello team\n> quoted line\nSee you\n-- \nJohn Smith\nCEO"
    assert clean_body(text, 1000) == "Hello team\nSee you"


def test_clean_body_keeps_content_when_marker_is_first_line():
    # A body that *starts* with a forwarded header must not be emptied.
    text = "-----Original Message-----\nFrom: Jane\nSent: Monday\nPricing is 10k."
    assert "Pricing is 10k." in clean_body(text, 1000)


def test_clean_body_truncates_with_ellipsis():
    out = clean_body("a" * 200, 50)
    assert len(out) == 50
    assert out.endswith("…")


def test_clean_body_empty():
    assert clean_body("", 100) == ""


def test_html_to_text_drops_scripts_and_keeps_block_breaks():
    html = "<html><head><style>p{}</style></head><body><p>Hello</p><script>x()</script><div>World</div></body></html>"
    text = html_to_text(html)
    assert "x()" not in text and "p{}" not in text
    assert "Hello" in text and "World" in text
    assert text.index("Hello") < text.index("World")

