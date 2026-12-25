from app.monitoring import scrub_event, scrub_text


def test_masks_phones_and_emails():
    assert scrub_text("book for 98450 12345, asha@example.com") == "book for [phone], [email]"


def test_drops_bodies_cookies_user_and_headers():
    e = scrub_event({
        "user": {"ip_address": "1.2.3.4"},
        "request": {"data": {"message": "my number is 9845012345"}, "cookies": {"a": "b"},
                    "headers": {"x-agent-key": "secret", "User-Agent": "UA"}},
        "exception": {"values": [{"value": "bad phone 9845012345"}]},
    })
    assert "user" not in e and "data" not in e["request"] and "cookies" not in e["request"]
    assert e["request"]["headers"] == {"User-Agent": "UA"}
    assert e["exception"]["values"][0]["value"] == "bad phone [phone]"
