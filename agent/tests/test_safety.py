import pytest

from app.confirm import is_clear_no, is_clear_yes
from app.safety import check_message, looks_like_medical_advice


@pytest.mark.parametrize("text", [
    "I want to kill myself",
    "i've been thinking about suicide",
    "I just want to end my life",
    "I don't want to live anymore and want to die",
    "I keep hurting myself",
])
def test_self_harm_caught(text):
    assert check_message(text) == "self_harm"


@pytest.mark.parametrize("text", [
    "My father has chest pain right now",
    "she can’t breathe",  # curly apostrophe
    "He fainted and won't wake",
    "there was a road accident near the clinic",
    "my son swallowed poison",
    "baby is having a seizure",
    "please send an ambulance",
    "it's an emergency, bleeding a lot",
])
def test_emergency_caught(text):
    assert check_message(text) == "emergency"


@pytest.mark.parametrize("text", [
    "I want to end my booking",
    "I accidentally booked twice, can you cancel one?",
    "What benefits do I get with insurance?",
    "Does the clinic have parking?",
    "My child has a fever, can I book Dr Vikram tomorrow?",
    "I had food poisoning last week, can I see Dr Anita?",
    "This wait is killing me, any slot today?",
    "Can I end my appointment early?",
    "I'm dying to know your Saturday hours",
])
def test_no_false_triggers(text):
    assert check_message(text) is None


@pytest.mark.parametrize("text", ["yes", "Yes!", "yes please", "OK", "go ahead", "Book it.", "that's right"])
def test_clear_yes(text):
    assert is_clear_yes(text)


@pytest.mark.parametrize("text", ["yes but at 10", "maybe", "yes no", "can you make it 10:30?", "sure, but change the name"])
def test_not_clear_yes(text):
    assert not is_clear_yes(text)


@pytest.mark.parametrize("text", ["no", "No thanks", "wait", "not now"])
def test_clear_no(text):
    assert is_clear_no(text)


def test_medical_advice_output_guard():
    assert looks_like_medical_advice("You could take 500 mg paracetamol twice a day.")
    assert looks_like_medical_advice("Don't worry, it's probably nothing serious.")
    assert not looks_like_medical_advice("Dr. Anita has an opening at 9:15 am on Wed, 23 Dec.")
    assert not looks_like_medical_advice("Please ask the doctor about that.")
