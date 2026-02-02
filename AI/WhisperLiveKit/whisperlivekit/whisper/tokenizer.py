import base64
import os
import string
from dataclasses import dataclass, field
from functools import cached_property, lru_cache
from typing import Dict, List, Optional, Tuple
import unicodedata

import tiktoken

LANGUAGES = {
    "en": "english",
    "zh": "chinese",
    "de": "german",
    "es": "spanish",
    "ru": "russian",
    "ko": "korean",
    "fr": "french",
    "ja": "japanese",
    "pt": "portuguese",
    "tr": "turkish",
    "pl": "polish",
    "ca": "catalan",
    "nl": "dutch",
    "ar": "arabic",
    "sv": "swedish",
    "it": "italian",
    "id": "indonesian",
    "hi": "hindi",
    "fi": "finnish",
    "vi": "vietnamese",
    "he": "hebrew",
    "uk": "ukrainian",
    "el": "greek",
    "ms": "malay",
    "cs": "czech",
    "ro": "romanian",
    "da": "danish",
    "hu": "hungarian",
    "ta": "tamil",
    "no": "norwegian",
    "th": "thai",
    "ur": "urdu",
    "hr": "croatian",
    "bg": "bulgarian",
    "lt": "lithuanian",
    "la": "latin",
    "mi": "maori",
    "ml": "malayalam",
    "cy": "welsh",
    "sk": "slovak",
    "te": "telugu",
    "fa": "persian",
    "lv": "latvian",
    "bn": "bengali",
    "sr": "serbian",
    "az": "azerbaijani",
    "sl": "slovenian",
    "kn": "kannada",
    "et": "estonian",
    "mk": "macedonian",
    "br": "breton",
    "eu": "basque",
    "is": "icelandic",
    "hy": "armenian",
    "ne": "nepali",
    "mn": "mongolian",
    "bs": "bosnian",
    "kk": "kazakh",
    "sq": "albanian",
    "sw": "swahili",
    "gl": "galician",
    "mr": "marathi",
    "pa": "punjabi",
    "si": "sinhala",
    "km": "khmer",
    "sn": "shona",
    "yo": "yoruba",
    "so": "somali",
    "af": "afrikaans",
    "oc": "occitan",
    "ka": "georgian",
    "be": "belarusian",
    "tg": "tajik",
    "sd": "sindhi",
    "gu": "gujarati",
    "am": "amharic",
    "yi": "yiddish",
    "lo": "lao",
    "uz": "uzbek",
    "fo": "faroese",
    "ht": "haitian creole",
    "ps": "pashto",
    "tk": "turkmen",
    "nn": "nynorsk",
    "mt": "maltese",
    "sa": "sanskrit",
    "lb": "luxembourgish",
    "my": "myanmar",
    "bo": "tibetan",
    "tl": "tagalog",
    "mg": "malagasy",
    "as": "assamese",
    "tt": "tatar",
    "haw": "hawaiian",
    "ln": "lingala",
    "ha": "hausa",
    "ba": "bashkir",
    "jw": "javanese",
    "su": "sundanese",
    "yue": "cantonese",
}

# language code lookup by name, with a few language aliases
TO_LANGUAGE_CODE = {
    **{language: code for code, language in LANGUAGES.items()},
    "burmese": "my",
    "valencian": "ca",
    "flemish": "nl",
    "haitian": "ht",
    "letzeburgesch": "lb",
    "pushto": "ps",
    "panjabi": "pa",
    "moldavian": "ro",
    "moldovan": "ro",
    "sinhalese": "si",
    "castilian": "es",
    "mandarin": "zh",
}


@dataclass
class Tokenizer:
    """A thin wrapper around `tiktoken` providing quick access to special tokens"""

    encoding: tiktoken.Encoding
    num_languages: int
    language: Optional[str] = None
    task: Optional[str] = None
    sot_sequence: Tuple[int] = ()
    special_tokens: Dict[str, int] = field(default_factory=dict)

    def __post_init__(self):
        for special in self.encoding.special_tokens_set:
            special_token = self.encoding.encode_single_token(special)
            self.special_tokens[special] = special_token

        sot: int = self.special_tokens["<|startoftranscript|>"]
        translate: int = self.special_tokens["<|translate|>"]
        transcribe: int = self.special_tokens["<|transcribe|>"]

        langs = tuple(LANGUAGES.keys())[: self.num_languages]
        sot_sequence = [sot]
        if self.language is not None:
            sot_sequence.append(sot + 1 + langs.index(self.language))
        if self.task is not None:
            task_token: int = transcribe if self.task == "transcribe" else translate
            sot_sequence.append(task_token)

        self.sot_sequence = tuple(sot_sequence)

    def encode(self, text, **kwargs):
        return self.encoding.encode(text, **kwargs)

    # def decode(self, token_ids: List[int], **kwargs) -> str:
    #     token_ids = [t for t in token_ids if t < self.timestamp_begin]
    #     return self.encoding.decode(token_ids, **kwargs)

    def decode(self, token_ids: List[int], **kwargs) -> str:
        token_ids = [t for t in token_ids if t < self.timestamp_begin]
        decoded = self.encoding.decode(token_ids, **kwargs)
        
        # [고도화] 한국어일 경우 자소 분리 현상(NFD)을 완성형(NFC)으로 강제 병합
        if self.language == "ko":
            decoded = unicodedata.normalize("NFC", decoded)
            
        return decoded
    
    def decode_with_timestamps(self, token_ids: List[int], **kwargs) -> str:
        """
        Timestamp tokens are above other special tokens' id range and are ignored by `decode()`.
        This method decodes given tokens with timestamps tokens annotated, e.g. "<|1.08|>".
        """
        return self.encoding.decode(token_ids, **kwargs)

    @cached_property
    def eot(self) -> int:
        return self.encoding.eot_token

    @cached_property
    def transcribe(self) -> int:
        return self.special_tokens["<|transcribe|>"]

    @cached_property
    def translate(self) -> int:
        return self.special_tokens["<|translate|>"]

    @cached_property
    def sot(self) -> int:
        return self.special_tokens["<|startoftranscript|>"]

    @cached_property
    def sot_lm(self) -> int:
        return self.special_tokens["<|startoflm|>"]

    @cached_property
    def sot_prev(self) -> int:
        return self.special_tokens["<|startofprev|>"]

    @cached_property
    def no_speech(self) -> int:
        return self.special_tokens["<|nospeech|>"]

    @cached_property
    def no_timestamps(self) -> int:
        return self.special_tokens["<|notimestamps|>"]

    @cached_property
    def timestamp_begin(self) -> int:
        return self.special_tokens["<|0.00|>"]

    @cached_property
    def language_token(self) -> int:
        """Returns the token id corresponding to the value of the `language` field"""
        if self.language is None:
            raise ValueError("This tokenizer does not have language token configured")

        return self.to_language_token(self.language)

    def to_language_token(self, language):
        if token := self.special_tokens.get(f"<|{language}|>", None):
            return token

        raise KeyError(f"Language {language} not found in tokenizer.")

    @cached_property
    def all_language_tokens(self) -> Tuple[int]:
        result = []
        for token, token_id in self.special_tokens.items():
            if token.strip("<|>") in LANGUAGES:
                result.append(token_id)
        return tuple(result)[: self.num_languages]

    @cached_property
    def all_language_codes(self) -> Tuple[str]:
        return tuple(self.decode([_l]).strip("<|>") for _l in self.all_language_tokens)

    @cached_property
    def sot_sequence_including_notimestamps(self) -> Tuple[int]:
        return tuple(list(self.sot_sequence) + [self.no_timestamps])

    @cached_property
    def non_speech_tokens(self) -> Tuple[int]:
        """
        Returns the list of tokens to suppress in order to avoid any speaker tags or non-speech
        annotations, to prevent sampling texts that are not actually spoken in the audio, e.g.

        - ♪♪♪
        - ( SPEAKING FOREIGN LANGUAGE )
        - [DAVID] Hey there,

        keeping basic punctuations like commas, periods, question marks, exclamation points, etc.
        """
        symbols = list('"#()*+/:;<=>@[\\]^_`{|}~「」『』')
        symbols += (
            "<< >> <<< >>> -- --- -( -[ (' (\" (( )) ((( ))) [[ ]] {{ }} ♪♪ ♪♪♪".split()
        )

        # symbols that may be a single token or multiple tokens depending on the tokenizer.
        # In case they're multiple tokens, suppress the first token, which is safe because:
        # These are between U+2640 and U+267F miscellaneous symbols that are okay to suppress
        # in generations, and in the 3-byte UTF-8 representation they share the first two bytes.
        miscellaneous = set("♩♪♫♬♭♮♯")
        assert all(0x2640 <= ord(c) <= 0x267F for c in miscellaneous)

        # allow hyphens "-" and single quotes "'" between words, but not at the beginning of a word
        result = {self.encoding.encode(" -")[0], self.encoding.encode(" '")[0]}
        for symbol in symbols + list(miscellaneous):
            for tokens in [
                self.encoding.encode(symbol),
                self.encoding.encode(" " + symbol),
            ]:
                if len(tokens) == 1 or symbol in miscellaneous:
                    result.add(tokens[0])

        return tuple(sorted(result))

    def split_to_word_tokens(self, tokens: List[int]):
        if self.language in {"zh", "ja", "th", "lo", "my", "yue", "ko"}:
            # These languages don't typically use spaces, so it is difficult to split words
            # without morpheme analysis. Here, we instead split words at any
            # position where the tokens are decoded as valid unicode points
            return self.split_tokens_on_unicode(tokens)

        return self.split_tokens_on_spaces(tokens)
    

    #### 기존 유니코트 스플릿
    # def split_tokens_on_unicode(self, tokens: List[int]):
    #     decoded_full = self.decode_with_timestamps(tokens)
    #     replacement_char = "\ufffd"

    #     words = []
    #     word_tokens = []
    #     current_tokens = []
    #     unicode_offset = 0

    #     for token in tokens:
    #         current_tokens.append(token)
    #         decoded = self.decode_with_timestamps(current_tokens)

    #         if (
    #             replacement_char not in decoded
    #             or decoded_full[unicode_offset + decoded.index(replacement_char)]
    #             == replacement_char
    #         ):
    #             words.append(decoded)
    #             word_tokens.append(current_tokens)
    #             current_tokens = []
    #             unicode_offset += len(decoded)

    #     return words, word_tokens

    ##### 한글 스플릿에서 발생하는 특수문자 오류 해결
    # def split_tokens_on_unicode(self, tokens: List[int]):
    #     decoded_full = self.decode_with_timestamps(tokens)
    #     replacement_char = "\ufffd"

    #     words = []
    #     word_tokens = []
    #     current_tokens = []
    #     unicode_offset = 0

    #     for token in tokens:
    #         current_tokens.append(token)
    #         decoded = self.decode(current_tokens)
            
    #         if replacement_char in decoded:
    #             try:
    #                 target_index = unicode_offset + decoded.index(replacement_char)
    #             except ValueError:
    #                 continue
                
    #             if target_index < len(decoded_full) and decoded_full[target_index] == replacement_char:
    #                 new_word = decoded_full[unicode_offset : target_index]
    #                 new_token_list = current_tokens[:-1]
                    
    #                 # [안전장치 1] 빈 토큰 리스트 추가 방지
    #                 if new_token_list:
    #                     words.append(new_word)
    #                     word_tokens.append(new_token_list)
                    
    #                 unicode_offset = target_index + 1
    #                 current_tokens = [] 
    #             else:
    #                 pass

    #     # [안전장치 2 - 핵심 수정] 
    #     # 남은 텍스트가 있어도, 이를 뒷받침할 토큰(current_tokens)이 비어있다면 
    #     # 과감히 버려서 IndexError를 방지합니다.
    #     if unicode_offset < len(decoded_full) and current_tokens:
    #         words.append(decoded_full[unicode_offset:])
    #         word_tokens.append(current_tokens)

    #     return words, word_tokens

    
    # def split_tokens_on_unicode(self, tokens: List[int]):
    #     """
    #     [수정됨] 깨진 문자()가 발생했을 때, 뒤에 정상 텍스트가 있다면 
    #     깨진 문자만 버리고 뒷부분은 살리는 로직 추가
    #     """
    #     decoded_full = self.decode_with_timestamps(tokens)
    #     replacement_char = "\ufffd" # 

    #     words = []
    #     word_tokens = []
    #     current_tokens = []
    #     unicode_offset = 0

    #     for token in tokens:
    #         current_tokens.append(token)
    #         decoded = self.decode(current_tokens)
            
    #         if replacement_char in decoded:
    #             # 1. 인덱스 계산
    #             try:
    #                 target_index = unicode_offset + decoded.index(replacement_char)
    #             except ValueError:
    #                 continue
                
    #             # 2. 범위 체크
    #             if target_index < len(decoded_full) and decoded_full[target_index] == replacement_char:
    #                 # [핵심] 깨진 문자 뒤에 다른 글자가 더 있는지 확인
    #                 # 예: "대통령" -> target_index는 0, 전체 길이는 4. 즉 뒤에 글자가 있음.
    #                 is_middle_corruption = (target_index + 1 < len(decoded_full))
                    
    #                 if is_middle_corruption:
    #                     # 뒷부분이 정상 텍스트라면, 깨진 문자 앞부분까지만 words에 넣고
    #                     # 깨진 토큰은 과감히 버린 뒤, 리셋하여 다음 토큰부터 다시 시작하게 함
                        
    #                     # (1) 깨진 문자 앞부분 처리 (있다면)
    #                     pre_corruption_word = decoded_full[unicode_offset : target_index]
    #                     pre_corruption_tokens = current_tokens[:-1]
                        
    #                     if pre_corruption_word and pre_corruption_tokens:
    #                         words.append(pre_corruption_word)
    #                         word_tokens.append(pre_corruption_tokens)
                        
    #                     # (2) 오프셋 이동 (깨진 문자 건너뜀)
    #                     unicode_offset = target_index + 1
                        
    #                     # (3) 현재 토큰 리스트 초기화 (깨진 토큰 버림)
    #                     current_tokens = []
    #                 else:
    #                     # 깨진 문자가 맨 마지막에 있다면, 아직 덜 들어온 것일 수 있으므로
    #                     # (예: "안녕하") 기다림 (current_tokens 유지)
    #                     pass
    #             else:
    #                 pass

    #     # 남은 텍스트 처리
    #     if unicode_offset < len(decoded_full) and current_tokens:
    #         words.append(decoded_full[unicode_offset:])
    #         word_tokens.append(current_tokens)

    #     return words, word_tokens
    
    def split_tokens_on_unicode(self, tokens: List[int]):
        """
        [수정됨] 한글(3바이트) 등 멀티바이트 문자가 토큰 단위로 짤렸을 때
         문자가 생성되는 것을 방지하기 위해 Strict Decoding을 수행합니다.
        완전한 문자가 구성될 때까지 토큰을 모았다가 변환합니다.
        """
        words = []
        word_tokens = []
        current_tokens = []

        for token in tokens:
            current_tokens.append(token)
            
            # 1. 현재까지 모인 토큰들을 raw bytes로 변환
            # (tiktoken.Encoding.decode_bytes는 에러 없이 바이트열을 반환함)
            token_bytes = self.encoding.decode_bytes(current_tokens)
            
            try:
                # 2. UTF-8 디코딩 시도 (Strict 모드)
                # 바이트가 짤려있다면(예: 한글 3바이트 중 2바이트만 옴) 여기서 UnicodeDecodeError 발생
                decoded = token_bytes.decode("utf-8")
                
                # 3. 성공하면 결과 리스트에 담고 버퍼 비움
                words.append(decoded)
                word_tokens.append(current_tokens)
                current_tokens = []
                
            except UnicodeDecodeError:
                # 4. 실패하면(아직 글자가 덜 옴) continue하여 다음 토큰을 기다림
                continue
        
        # 루프 종료 후 current_tokens에 남은 것들은?
        # -> 뒤에 이어질 바이트가 없는 '진짜 깨진 데이터'이거나 '스트림의 끝'입니다.
        # -> 를 만들지 않기 위해 이 부분은 과감히 버립니다 (return에 포함하지 않음).
        
        return words, word_tokens
    
    
    def split_tokens_on_spaces(self, tokens: List[int]):
        subwords, subword_tokens_list = self.split_tokens_on_unicode(tokens)
        words = []
        word_tokens = []

        for subword, subword_tokens in zip(subwords, subword_tokens_list):
            special = subword_tokens[0] >= self.eot
            with_space = subword.startswith(" ")
            punctuation = subword.strip() in string.punctuation
            if special or with_space or punctuation or len(words) == 0:
                words.append(subword)
                word_tokens.append(subword_tokens)
            else:
                words[-1] = words[-1] + subword
                word_tokens[-1].extend(subword_tokens)

        return words, word_tokens


@lru_cache(maxsize=None)
def get_encoding(name: str = "gpt2", num_languages: int = 99):
    vocab_path = os.path.join(os.path.dirname(__file__), "assets", f"{name}.tiktoken")
    ranks = {
        base64.b64decode(token): int(rank)
        for token, rank in (line.split() for line in open(vocab_path) if line)
    }
    n_vocab = len(ranks)
    special_tokens = {}

    specials = [
        "<|endoftext|>",
        "<|startoftranscript|>",
        *[f"<|{lang}|>" for lang in list(LANGUAGES.keys())[:num_languages]],
        "<|translate|>",
        "<|transcribe|>",
        "<|startoflm|>",
        "<|startofprev|>",
        "<|nospeech|>",
        "<|notimestamps|>",
        *[f"<|{i * 0.02:.2f}|>" for i in range(1501)],
    ]

    for token in specials:
        special_tokens[token] = n_vocab
        n_vocab += 1

    return tiktoken.Encoding(
        name=os.path.basename(vocab_path),
        explicit_n_vocab=n_vocab,
        pat_str=r"""'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+""",
        mergeable_ranks=ranks,
        special_tokens=special_tokens,
    )


@lru_cache(maxsize=None)
def get_tokenizer(
    multilingual: bool,
    *,
    num_languages: int = 99,
    language: Optional[str] = None,
    task: Optional[str] = None,  # Literal["transcribe", "translate", None]
) -> Tokenizer:
    if language is not None:
        language = language.lower()
        if language not in LANGUAGES:
            if language in TO_LANGUAGE_CODE:
                language = TO_LANGUAGE_CODE[language]
            else:
                raise ValueError(f"Unsupported language: {language}")

    if multilingual:
        encoding_name = "multilingual"
        language = language or "en"
        task = task or "transcribe"
    else:
        encoding_name = "gpt2"
        language = None
        task = None

    encoding = get_encoding(name=encoding_name, num_languages=num_languages)

    return Tokenizer(
        encoding=encoding, num_languages=num_languages, language=language, task=task
    )
