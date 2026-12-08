import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from presidio_analyzer import AnalyzerEngine, Pattern, PatternRecognizer, RecognizerRegistry
from presidio_analyzer.nlp_engine import NlpEngineProvider
from presidio_analyzer.predefined_recognizers import (
    CreditCardRecognizer,
    EmailRecognizer,
    IbanRecognizer,
    IpRecognizer,
    PhoneRecognizer,
    PlPeselRecognizer,
    SpacyRecognizer,
)
from presidio_anonymizer import AnonymizerEngine
from presidio_anonymizer.entities import OperatorConfig

LANGUAGES = ("pl", "en")
TEXT_LIMIT = 20000
SCORE_THRESHOLD = 0.35
PHONE_REGIONS = ("PL", "GB", "US", "DE", "UA", "CZ", "SK", "LT", "FR", "IE", "NL")

LABELS = {
    "PERSON": "PERSON",
    "EMAIL_ADDRESS": "EMAIL",
    "PHONE_NUMBER": "PHONE",
    "IBAN_CODE": "IBAN",
    "CREDIT_CARD": "CARD",
    "IP_ADDRESS": "IP",
    "PL_PESEL": "PESEL",
    "PL_ID_CARD": "DOWOD",
}

ID_CARD_WEIGHTS = (7, 3, 1, 9, 7, 3, 1, 7, 3)


class PlIdCardRecognizer(PatternRecognizer):
    PATTERNS = [Pattern("DOWOD", r"\b[A-Z]{3}\s?[0-9]{6}\b", 0.3)]
    CONTEXT = ["dowód", "dowodu", "dowodem", "osobisty", "osobistego", "seria", "numer"]

    def __init__(self, supported_language):
        super().__init__(
            supported_entity="PL_ID_CARD",
            patterns=self.PATTERNS,
            context=self.CONTEXT,
            supported_language=supported_language,
            name=f"PlIdCardRecognizer_{supported_language}",
        )

    def validate_result(self, pattern_text):
        raw = pattern_text.replace(" ", "")
        if len(raw) != 9:
            return False
        values = [ord(char) - 55 for char in raw[:3]] + [int(char) for char in raw[3:]]
        return sum(value * weight for value, weight in zip(values, ID_CARD_WEIGHTS)) % 10 == 0


def build_analyzer():
    provider = NlpEngineProvider(
        nlp_configuration={
            "nlp_engine_name": "spacy",
            "models": [
                {"lang_code": "pl", "model_name": os.environ.get("PRESIDIO_PL_MODEL", "pl_core_news_md")},
                {"lang_code": "en", "model_name": os.environ.get("PRESIDIO_EN_MODEL", "en_core_web_md")},
            ],
            "ner_model_configuration": {
                "model_to_presidio_entity_mapping": {"persName": "PERSON", "PERSON": "PERSON", "PER": "PERSON"},
                "low_score_entity_names": [],
                "labels_to_ignore": ["date", "time", "geogName", "orgName", "placeName"],
            },
        }
    )
    nlp_engine = provider.create_engine()
    registry = RecognizerRegistry(supported_languages=list(LANGUAGES))
    for lang in LANGUAGES:
        registry.add_recognizer(SpacyRecognizer(supported_language=lang, supported_entities=["PERSON"]))
        registry.add_recognizer(EmailRecognizer(supported_language=lang))
        registry.add_recognizer(PhoneRecognizer(supported_language=lang, supported_regions=PHONE_REGIONS))
        registry.add_recognizer(IbanRecognizer(supported_language=lang))
        registry.add_recognizer(CreditCardRecognizer(supported_language=lang))
        registry.add_recognizer(IpRecognizer(supported_language=lang))
        registry.add_recognizer(
            PlPeselRecognizer(
                supported_language=lang,
                patterns=[Pattern("PESEL", r"\b[0-9]{2}([02468][1-9]|[13579][012])(0[1-9]|1[0-9]|2[0-9]|3[01])[0-9]{5}\b", 0.4)],
                name=f"PlPeselRecognizer_{lang}",
            )
        )
        registry.add_recognizer(PlIdCardRecognizer(supported_language=lang))
    return AnalyzerEngine(nlp_engine=nlp_engine, registry=registry, supported_languages=list(LANGUAGES))


analyzer = build_analyzer()
anonymizer = AnonymizerEngine()
operators = {entity: OperatorConfig("replace", {"new_value": f"<{label}>"}) for entity, label in LABELS.items()}
lock = threading.Lock()


def anonymize(text, language):
    lang = language if language in LANGUAGES else "pl"
    with lock:
        found = analyzer.analyze(text=text, language=lang, entities=list(LABELS), score_threshold=SCORE_THRESHOLD)
        result = anonymizer.anonymize(text=text, analyzer_results=found, operators=operators)
    return result.text


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def authorized(self):
        token = os.environ.get("PRESIDIO_TOKEN", "")
        return not token or self.headers.get("Authorization", "") == f"Bearer {token}"

    def do_GET(self):
        if self.path == "/health":
            return self.reply(200, {"ok": True})
        return self.reply(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/anonymize":
            return self.reply(404, {"error": "not found"})
        if not self.authorized():
            return self.reply(401, {"error": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            data = json.loads(self.rfile.read(min(length, TEXT_LIMIT * 4)) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self.reply(400, {"error": "invalid json"})
        text = data.get("text")
        if not isinstance(text, str):
            return self.reply(400, {"error": "text is required"})
        text = text[:TEXT_LIMIT]
        if not text.strip():
            return self.reply(200, {"text": text})
        return self.reply(200, {"text": anonymize(text, str(data.get("language") or "pl"))})

    def log_message(self, format, *args):
        pass


if __name__ == "__main__":
    host = os.environ.get("PRESIDIO_HOST", "127.0.0.1")
    port = int(os.environ.get("PRESIDIO_PORT", "5001"))
    ThreadingHTTPServer((host, port), Handler).serve_forever()
