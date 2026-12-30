"""Automatic Uzbekistan region (viloyat) and city/district extraction from order addresses."""
import re

CYRILLIC_TO_LATIN = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo",
    "ж": "j", "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m",
    "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "x", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh", "ъ": "",
    "ы": "i", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "ў": "o'", "қ": "q", "ғ": "g'", "ҳ": "h",
}

APOSTROPHES_RE = re.compile(r"[\'’`ʻʼʹʽ]")


def normalize_location_text(text: str) -> str:
    """Transliterate Cyrillic to Latin, normalize apostrophes, and lowercase."""
    if not text:
        return ""
    out_chars: list[str] = []
    for ch in text.lower():
        if ch in CYRILLIC_TO_LATIN:
            out_chars.append(CYRILLIC_TO_LATIN[ch])
        else:
            out_chars.append(ch)
    joined = "".join(out_chars)
    joined = APOSTROPHES_RE.sub("'", joined)
    joined = re.sub(r"\s+", " ", joined).strip()
    return joined


def _compact_key(text: str) -> str:
    """Normalize text removing apostrophes and punctuation for fuzzy matching."""
    norm = normalize_location_text(text)
    norm = norm.replace("'", "")
    norm = re.sub(r"[^a-z0-9\s-]", " ", norm)
    return re.sub(r"\s+", " ", norm).strip()


# Each entry: (Canonical Region Name, region keywords, [(Canonical City/District, keywords)])
UZBEKISTAN_REGIONS: list[tuple[str, tuple[str, ...], list[tuple[str, tuple[str, ...]]]]] = [
    (
        "Toshkent viloyati",
        ("toshkent viloyat", "tashkent region", "tashkent province", "tosh vil"),
        [
            ("Nurafshon", ("nurafshon", "toytepa")),
            ("Chirchiq", ("chirchiq", "chirchik")),
            ("Olmaliq", ("olmaliq", "almalyk")),
            ("Angren", ("angren",)),
            ("Bekobod", ("bekobod", "bekabad")),
            ("Yangiyo'l", ("yangiyol", "yangiyul")),
            ("Ohangaron", ("ohangaron", "akhangaran")),
            ("Qibray", ("qibray", "kibray")),
            ("Zangiota", ("zangiota",)),
            ("Bo'stonliq", ("bostonliq", "bostanlik", "g'azalkent", "gazalkent", "chorvoq", "charvak")),
            ("Parkent", ("parkent",)),
            ("Chinoz", ("chinoz", "chinaz")),
            ("Piskent", ("piskent",)),
            ("Oqqo'rg'on", ("oqqorgon", "akkurgan")),
            ("Bo'ka", ("boka", "buka")),
            ("Quyi Chirchiq", ("quyi chirchiq",)),
            ("O'rta Chirchiq", ("orta chirchiq",)),
            ("Yuqori Chirchiq", ("yuqori chirchiq",)),
            ("Toshkent tumani", ("toshkent tuman", "keles")),
        ],
    ),
    (
        "Toshkent shahri",
        ("toshkent", "tashkent"),
        [
            ("Chilonzor tumani", ("chilonzor", "chilanzar")),
            ("Yunusobod tumani", ("yunusobod", "yunusabad")),
            ("Sergeli tumani", ("sergeli", "sirgali")),
            ("Mirzo Ulug'bek tumani", ("mirzo ulugbek", "ulugbek")),
            ("Shayxontohur tumani", ("shayxontohur", "shaykhantaur", "shayhontohur", "chorsu")),
            ("Olmazor tumani", ("olmazor", "almazar")),
            ("Yakkasaroy tumani", ("yakkasaroy", "yakkasaray")),
            ("Mirobod tumani", ("mirobod", "mirabad")),
            ("Yashnobod tumani", ("yashnobod", "yashnabad", "hamza")),
            ("Uchtepa tumani", ("uchtepa",)),
            ("Bektemir tumani", ("bektemir",)),
            ("Yangihayot tumani", ("yangihayot", "yangi hayot")),
        ],
    ),
    (
        "Surxondaryo viloyati",
        ("surxondaryo", "surxandaryo", "surkhandarya", "surhandarya"),
        [
            ("Termiz", ("termiz", "termez")),
            ("Denov", ("denov", "denau")),
            ("Sho'rchi", ("shorchi", "shurchi")),
            ("Qumqo'rg'on", ("qumqorgon", "kumkurgan")),
            ("Jarqo'rg'on", ("jarqorgon", "djarkurgan", "jarkurgan")),
            ("Sherobod", ("sherobod", "sherabad")),
            ("Boysun", ("boysun", "baysun")),
            ("Muzrabot", ("muzrabot", "muzrabat")),
            ("Oltinsoy", ("oltinsoy", "altinsay")),
            ("Sariosiyo", ("sariosiyo", "saryasiya")),
            ("Uzun", ("uzun",)),
            ("Angor", ("angor",)),
            ("Bandixon", ("bandixon", "bandikhan")),
            ("Qiziriq", ("qiziriq", "kizirik")),
        ],
    ),
    (
        "Samarqand viloyati",
        ("samarqand", "samarkand"),
        [
            ("Samarqand", ("samarqand", "samarkand", "registon")),
            ("Kattaqo'rg'on", ("kattaqorgon", "kattakurgan")),
            ("Urgut", ("urgut",)),
            ("Bulung'ur", ("bulungur",)),
            ("Ishtixon", ("ishtixon", "ishtikhan")),
            ("Jomboy", ("jomboy", "djambay", "jambay")),
            ("Narpay", ("narpay", "oqtosh")),
            ("Nurobod", ("nurobod", "nurabad")),
            ("Oqdaryo", ("oqdaryo", "akdarya")),
            ("Pastdarg'om", ("pastdargom", "juma")),
            ("Paxtachi", ("paxtachi", "pakhtachi")),
            ("Payariq", ("payariq", "payarik", "chelak")),
            ("Qo'shrabot", ("qoshrabot", "koshrabat")),
            ("Toyloq", ("toyloq", "taylak")),
        ],
    ),
    (
        "Andijon viloyati",
        ("andijon", "andijan"),
        [
            ("Andijon", ("andijon", "andijan")),
            ("Asaka", ("asaka",)),
            ("Xonobod", ("xonobod", "khanabad")),
            ("Shahrixon", ("shahrixon", "shakhrikhan")),
            ("Marhamat", ("marhamat",)),
            ("Buloqboshi", ("buloqboshi", "bulakbashi")),
            ("Qo'rg'ontepa", ("qorgontepa", "kurgantepa")),
            ("Paxtaobod", ("paxtaobod", "pakhtaabad")),
            ("Baliqchi", ("baliqchi",)),
            ("Izboskan", ("izboskan", "poytug")),
            ("Jalaquduq", ("jalaquduq",)),
            ("Oltinko'l", ("oltinkol", "altinkul")),
            ("Xo'jaobod", ("xojaobod", "khodjaabad")),
            ("Bo'ston", ("boston", "boz")),
            ("Ulug'nor", ("ulugnor",)),
        ],
    ),
    (
        "Farg'ona viloyati",
        ("fargona", "fergana", "ferghana"),
        [
            ("Farg'ona", ("fargona", "fergana", "ferghana")),
            ("Qo'qon", ("qoqon", "kokand")),
            ("Marg'ilon", ("margilon", "margilan")),
            ("Quvasoy", ("quvasoy", "kuvasay")),
            ("Quva", ("quva", "kuva")),
            ("Rishton", ("rishton", "rishtan")),
            ("Beshariq", ("beshariq", "besharik")),
            ("Bog'dod", ("bogdod", "bagdad")),
            ("Buvayda", ("buvayda",)),
            ("Dang'ara", ("dangara",)),
            ("Oltiariq", ("oltiariq", "altiarik")),
            ("Qo'shtepa", ("qoshtepa",)),
            ("Toshloq", ("toshloq", "tashlak")),
            ("Uchko'prik", ("uchkoprik",)),
            ("Yozyovon", ("yozyovon",)),
            ("Furqat", ("furqat",)),
            ("So'x", ("sox", "sokh")),
        ],
    ),
    (
        "Namangan viloyati",
        ("namangan",),
        [
            ("Namangan", ("namangan",)),
            ("Chust", ("chust",)),
            ("Kosonsoy", ("kosonsoy", "kasansay")),
            ("Pop", ("pop", "pap")),
            ("To'raqo'rg'on", ("toraqorgon", "turakurgan")),
            ("Uchqo'rg'on", ("uchqorgon", "uchkurgan")),
            ("Chortoq", ("chortoq", "chartak")),
            ("Mingbuloq", ("mingbuloq", "mingbulak", "jomashoy")),
            ("Norin", ("norin", "haqqulobod")),
            ("Uychi", ("uychi",)),
            ("Yangiqo'rg'on", ("yangiqorgon", "yangikurgan")),
            ("Davlatobod", ("davlatobod",)),
        ],
    ),
    (
        "Buxoro viloyati",
        ("buxoro", "bukhara"),
        [
            ("Buxoro", ("buxoro", "bukhara")),
            ("Kogon", ("kogon", "kagan")),
            ("G'ijduvon", ("gijduvon", "gijduvan")),
            ("Romitan", ("romitan",)),
            ("Vobkent", ("vobkent",)),
            ("Shofirkon", ("shofirkon", "shafirkan")),
            ("Qorako'l", ("qorakol", "karakul")),
            ("Olot", ("olot", "alat")),
            ("Jondor", ("jondor",)),
            ("Peshku", ("peshku",)),
            ("Qorovulbozor", ("qorovulbozor", "karaulbazar")),
        ],
    ),
    (
        "Qashqadaryo viloyati",
        ("qashqadaryo", "kashkadarya"),
        [
            ("Qarshi", ("qarshi", "karshi")),
            ("Shahrisabz", ("shahrisabz", "shakhrisabz")),
            ("Kitob", ("kitob", "kitab")),
            ("Muborak", ("muborak", "mubarek")),
            ("G'uzor", ("guzor", "guzar")),
            ("Koson", ("koson", "kasan")),
            ("Chiroqchi", ("chiroqchi", "chirakchi")),
            ("Yakkabog'", ("yakkabog",)),
            ("Dehqonobod", ("dehqonobod", "dekhkanabad")),
            ("Qamashi", ("qamashi", "kamashi")),
            ("Kasbi", ("kasbi",)),
            ("Mirishkor", ("mirishkor",)),
            ("Nishon", ("nishon", "yangi nishon")),
            ("Ko'kdala", ("kokdala",)),
        ],
    ),
    (
        "Xorazm viloyati",
        ("xorazm", "khorezm"),
        [
            ("Urganch", ("urganch", "urgench")),
            ("Xiva", ("xiva", "khiva")),
            ("Pitnak", ("pitnak", "tuproqqala")),
            ("Hazorasp", ("hazorasp", "khazarasp")),
            ("Bog'ot", ("bogot", "bagat")),
            ("Gurlan", ("gurlan",)),
            ("Qo'shko'pir", ("qoshkopir", "koshkupir")),
            ("Shovot", ("shovot", "shavat")),
            ("Xonqa", ("xonqa", "khanka")),
            ("Yangiariq", ("yangiariq",)),
            ("Yangibozor", ("yangibozor",)),
        ],
    ),
    (
        "Jizzax viloyati",
        ("jizzax", "jizzakh", "djizak"),
        [
            ("Jizzax", ("jizzax", "jizzakh", "djizak")),
            ("Zomin", ("zomin", "zaamin")),
            ("G'allaorol", ("gallaorol", "gallyaaral")),
            ("Do'stlik", ("dostlik", "dustlik")),
            ("Paxtakor", ("paxtakor", "pakhtakor")),
            ("Zarbdor", ("zarbdor",)),
            ("Mirzacho'l", ("mirzachol", "gagarin")),
            ("Forish", ("forish", "farish")),
            ("Baxmal", ("baxmal", "bakhmal")),
            ("Arnasoy", ("arnasoy", "arnasay")),
            ("Sharof Rashidov", ("sharof rashidov",)),
            ("Yangiobod", ("yangiobod",)),
            ("Zafarobod", ("zafarobod",)),
        ],
    ),
    (
        "Navoiy viloyati",
        ("navoiy", "navoi"),
        [
            ("Navoiy", ("navoiy", "navoi")),
            ("Zarafshon", ("zarafshon", "zarafshan")),
            ("Uchquduq", ("uchquduq", "uchkuduk")),
            ("Karmana", ("karmana",)),
            ("Nurota", ("nurota", "nurata")),
            ("Qiziltepa", ("qiziltepa", "kiziltepa")),
            ("Xatirchi", ("xatirchi", "khatirchi", "yangirabot")),
            ("Konimex", ("konimex", "kanimekh")),
            ("Navbahor", ("navbahor",)),
            ("Tomdi", ("tomdi", "tamdy")),
        ],
    ),
    (
        "Sirdaryo viloyati",
        ("sirdaryo", "syrdarya"),
        [
            ("Guliston", ("guliston", "gulistan")),
            ("Yangiyer", ("yangiyer",)),
            ("Shirin", ("shirin",)),
            ("Baxt", ("baxt",)),
            ("Boyovut", ("boyovut", "bayaut")),
            ("Mirzaobod", ("mirzaobod",)),
            ("Oqoltin", ("oqoltin",)),
            ("Sardoba", ("sardoba",)),
            ("Sayxunobod", ("sayxunobod",)),
            ("Sirdaryo", ("sirdaryo", "syrdarya")),
            ("Xovos", ("xovos", "khavas")),
        ],
    ),
    (
        "Qoraqalpog'iston Respublikasi",
        ("qoraqalpogiston", "karakalpakstan", "qoraqalpoq"),
        [
            ("Nukus", ("nukus",)),
            ("Beruniy", ("beruniy", "biruni")),
            ("To'rtko'l", ("tortkol", "turtkul")),
            ("Qo'ng'irot", ("qongirot", "kungrad")),
            ("Xo'jayli", ("xojayli", "khodjeyli")),
            ("Chimboy", ("chimboy", "chimbay")),
            ("Mo'ynoq", ("moynoq", "muynak")),
            ("Taxiatosh", ("taxiatosh", "takhiatash")),
            ("Amudaryo", ("amudaryo", "mangit")),
            ("Ellikqal'a", ("ellikqala", "bostan")),
            ("Qanliko'l", ("qanlikol",)),
            ("Kegeyli", ("kegeyli",)),
            ("Qorao'zak", ("qoraozak",)),
            ("Shumanay", ("shumanay",)),
            ("Taxtako'pir", ("taxtakopir",)),
            ("Bo'zatov", ("bozatov",)),
        ],
    ),
]


def _word_match(haystack: str, needle: str) -> bool:
    pattern = r"(?<![a-z0-9])" + re.escape(needle) + r"(?![a-z0-9])"
    return bool(re.search(pattern, haystack))


def parse_region_and_city(address: str) -> tuple[str, str]:
    """Infer canonical (region, city) pair from a free-text Uzbek delivery address."""
    cleaned = _compact_key(address)
    if not cleaned:
        return "Boshqa hudud", "Aniqlanmagan"

    matched_region = ""
    matched_city = ""

    # 1) Match explicit region keywords first (respecting Toshkent viloyati before Toshkent shahri)
    for region_name, region_kws, cities in UZBEKISTAN_REGIONS:
        if any(_word_match(cleaned, kw) for kw in region_kws):
            matched_region = region_name
            for city_name, city_kws in cities:
                if any(_word_match(cleaned, kw) for kw in city_kws):
                    matched_city = city_name
                    break
            # If Toshkent viloyati matched but no city matched yet, keep checking city list
            if matched_region == "Toshkent shahri":
                # Verify it wasn't actually a Toshkent viloyati city written without "viloyati"
                _, _, tv_cities = UZBEKISTAN_REGIONS[0]
                for city_name, city_kws in tv_cities:
                    if any(_word_match(cleaned, kw) for kw in city_kws):
                        matched_region = "Toshkent viloyati"
                        matched_city = city_name
                        break
            break

    # 2) If region wasn't explicitly written, infer region & city from city/district name alone
    if not matched_region:
        for region_name, _region_kws, cities in UZBEKISTAN_REGIONS:
            for city_name, city_kws in cities:
                if any(_word_match(cleaned, kw) for kw in city_kws):
                    matched_region = region_name
                    matched_city = city_name
                    break
            if matched_region:
                break

    if not matched_region:
        matched_region = "Boshqa hudud"

    if not matched_city:
        if matched_region == "Toshkent shahri":
            matched_city = "Toshkent shahri"
        elif matched_region == "Boshqa hudud":
            first_part = (address or "").split(",")[0].strip()
            matched_city = first_part[:40] if first_part else "Aniqlanmagan"
        else:
            matched_city = "Markaz / Boshqa"

    return matched_region, matched_city


CANONICAL_REGION_NAMES: list[str] = [region[0] for region in UZBEKISTAN_REGIONS]
_CANONICAL_REGION_LOOKUP: dict[str, str] = {
    _compact_key(name): name for name in CANONICAL_REGION_NAMES
}


def normalize_canonical_region(value: str) -> str:
    """Return canonical region name if value matches a known Uzbekistan region, else ''."""
    if not value:
        return ""
    return _CANONICAL_REGION_LOOKUP.get(_compact_key(value), "")
