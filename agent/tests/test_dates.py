from datetime import date

import pytest

from app.dates import dates_asked, times_asked

MON = date(2030, 1, 7)  # a Monday


@pytest.mark.parametrize("text,expected", [
    ("Book Dr Meera on Thursday at 5 pm", {date(2030, 1, 10)}),
    ("tomorrow morning please", {date(2030, 1, 8)}),
    ("today at 8 am", {date(2030, 1, 7)}),
    ("day after tomorrow", {date(2030, 1, 9)}),
    ("next Thursday", {date(2030, 1, 10), date(2030, 1, 17)}),
    ("Tuesday or Thursday", {date(2030, 1, 8), date(2030, 1, 10)}),
    ("on 15 March 2030", {date(2030, 3, 15)}),
    ("Jan 17th works", {date(2030, 1, 17)}),
    ("the 17th then", {date(2030, 1, 17), date(2030, 2, 17)}),
    ("2030-01-09 please", {date(2030, 1, 9)}),
    ("this Sunday", {date(2030, 1, 13)}),
])
def test_dates_asked(text, expected):
    assert dates_asked(text, MON) == expected


@pytest.mark.parametrize("text", ["yes", "9:30 please", "Asha Rao, phone 98450 12345", "k7m4qx 9000000001 cancel it",
                                  "The 3rd one please", "the 2nd option", "1st slot is fine"])
def test_no_date_words(text):
    assert dates_asked(text, MON) is None


@pytest.mark.parametrize("text,expected", [
    ("at 5 pm", {"17:00"}),
    ("4:20 pm", {"16:20"}),
    ("10:00 am", {"10:00"}),
    ("9:07 am", {"09:07"}),
    ("10:30 please", {"10:30", "22:30"}),
    ("Friday at 11", {"11:00", "23:00"}),
    ("12 pm", {"12:00"}),
    ("5pm", {"17:00"}),
])
def test_times_asked(text, expected):
    assert times_asked(text) == expected


@pytest.mark.parametrize("text", ["yes", "Asha Rao, phone 98450 12345", "tomorrow morning", "the 17th", "Rohan Kumar, 9876543210"])
def test_no_time_words(text):
    assert times_asked(text) is None
