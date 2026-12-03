import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import REPO_ROOT, settings
from app.models import (
    Comment,
    District,
    Idea,
    PointEvent,
    Survey,
    SurveyOption,
    User,
    Vote,
    VoteAuditAttempt,
)
from app.security import generate_receipt_code, mask_esia_oid, mask_phone, normalize_phone

DISTRICT_SAH_MAP: dict[str, str] = {
    "avtodorozhny": "Автодорожнай уокурук",
    "gagarinsky": "Гагаринскай уокурук",
    "gubinsky": "Губинскай уокурук",
    "oktyabrsky": "Октябрьскай уокурук",
    "promyshlenny": "Промышленнай уокурук",
    "saisarsky": "Сайсаары уокуруга",
    "stroitelny": "Строительнай уокурук",
    "tsentralny": "Киин уокурук",
    "kangalassy": "Кангаласс микрооройуона",
    "markha": "Марха микрооройуона",
    "magan": "Маҕан сэлиэнньэтэ",
    "prigorodny": "Пригороднай сэлиэнньэ",
    "tabaga": "Табаҕа сэлиэнньэтэ",
    "tulagino-kildyamsky": "Тулагы-Киллэм нэһилиэгэ",
    "khatassky": "Хатас нэһилиэгэ",
}


def _load_json(filename: str) -> dict:
    candidate = Path(settings.seed_data_dir) / filename
    if not candidate.is_file():
        candidate = REPO_ROOT / filename
    return json.loads(candidate.read_text(encoding="utf-8"))


async def seed_database(db: AsyncSession, force: bool = False) -> None:
    """Idempotent seed: 15 Yakutsk districts, protected Survey #1, 19 realistic initiatives across all 15 districts and 12 categories."""
    if not force and not settings.seed_demo_data:
        return

    # 1. Seed 15 districts (id 1..15 in exact array order from data_Yakutsk.json)
    existing_districts = (await db.execute(select(func.count(District.id)))).scalar_one()
    if existing_districts == 0:
        data = _load_json("data_Yakutsk.json")
        for idx, item in enumerate(data["districts"], start=1):
            db.add(
                District(
                    id=idx,
                    slug=item["value"],
                    label=item["label"],
                    label_sah=DISTRICT_SAH_MAP.get(item["value"], item["label"]),
                )
            )
        await db.flush()

    # 2. Seed moderator + 4 demo citizens (esia_oid without SNILS, 152-FZ compliant)
    existing_users = (await db.execute(select(func.count(User.id)))).scalar_one()
    if existing_users == 0:
        mod_phone = normalize_phone("+79140000001")
        c1_phone = normalize_phone("+79141110001")
        c2_phone = normalize_phone("+79141110002")
        c3_phone = normalize_phone("+79141110003")
        c4_phone = normalize_phone("+79141110007")

        oid1 = "urn:esia:sbj_id:1000001001"
        oid3 = "urn:esia:sbj_id:1000001003"
        oid4 = "urn:esia:sbj_id:1000001007"

        db.add_all(
            [
                User(
                    id=1,
                    phone_normalized=mod_phone,
                    masked_phone=mask_phone(mod_phone),
                    full_name="Модератор ОА г. Якутска",
                    auth_method="sms",
                    is_esia_verified=False,
                    points=0,
                    is_moderator=True,
                ),
                User(
                    id=2,
                    phone_normalized=c1_phone,
                    masked_phone=mask_phone(c1_phone),
                    esia_oid=oid1,
                    masked_esia_oid=mask_esia_oid(oid1),
                    is_esia_verified=True,
                    full_name="Сардана Николаева",
                    auth_method="esia",
                    district_id=1,
                    points=114,
                    is_moderator=False,
                ),
                User(
                    id=3,
                    phone_normalized=c2_phone,
                    masked_phone=mask_phone(c2_phone),
                    is_esia_verified=False,
                    full_name="Николай Петров",
                    auth_method="sms",
                    district_id=2,
                    points=74,
                    is_moderator=False,
                ),
                User(
                    id=4,
                    phone_normalized=c3_phone,
                    masked_phone=mask_phone(c3_phone),
                    esia_oid=oid3,
                    masked_esia_oid=mask_esia_oid(oid3),
                    is_esia_verified=True,
                    full_name="Айтал Егоров",
                    auth_method="esia",
                    district_id=4,
                    points=47,
                    is_moderator=False,
                ),
                User(
                    id=5,
                    phone_normalized=c4_phone,
                    masked_phone=mask_phone(c4_phone),
                    esia_oid=oid4,
                    masked_esia_oid=mask_esia_oid(oid4),
                    is_esia_verified=True,
                    full_name="Туяра Семёнова",
                    auth_method="esia",
                    district_id=8,
                    points=87,
                    is_moderator=False,
                ),
            ]
        )
        await db.flush()

    # 3. Seed 19 realistic initiatives covering ALL 15 districts and ALL 12 categories of Yakutsk
    existing_ideas = (await db.execute(select(func.count(Idea.id)))).scalar_one()
    if existing_ideas == 0:
        init1 = _load_json("example_init_Yakutsk.json")
        now = datetime.now(timezone.utc)
        ideas = [
            # 1. Автодорожный округ (district_id=1) — official example_init_Yakutsk.json
            Idea(
                id=init1["id"],
                author_user_id=2,
                author_phone=normalize_phone(init1["author_phone"]),
                district_id=init1["district_id"],
                category="housing",
                title=init1["title"],
                title_sah="Автодорожнай уул., 12 дьиэ тиэргэнин сырдатыы",
                description=init1["description"],
                description_sah=(
                    "12 уонна 14 дьиэлэр икки ардыларыгар фонарь суох. Кыһын 16:00 чаастан хараҥарар, "
                    "оҕолор уонна аҕам саастаах дьон тахсалларыттан куттаналлар. Баар остуолбаларга 3 светодиоднай фонарь туруораргытыгар көрдөһөбүн."
                ),
                latitude=62.011800,
                longitude=129.708200,
                status="voting",
                official_reply=(
                    "Департамент ЖКХ и энергетики ОА г. Якутска подтвердил техническую возможность подключения "
                    "3 светодиодных светильников к существующим опорам. Инициатива вынесена на общегородское голосование."
                ),
                official_reply_sah=(
                    "Дьокуускай куорат Дьаһалтатын Дьиэ-уот, коммунальнай хаһаайыстыба департамена 3 светодиоднай "
                    "фонары туруорар кыах баарын бигэргэттэ. Көҕүлээһин куорат олохтоохторун куоластааһыныгар таҕыста."
                ),
                official_reply_at=now - timedelta(days=3),
                support_count=47,
                created_at=datetime.fromisoformat(init1["created_at"]),
            ),
            # 2. Гагаринский округ (district_id=2) — from app/src/lib/seed-data.ts
            Idea(
                id=2,
                author_user_id=3,
                author_phone=normalize_phone("+79141110002"),
                district_id=2,
                category="transport",
                title="Увеличение автобусов на маршруте №2 в час пик",
                title_sah="Сарсыарда уонна киэһэ 2 №-дээх маршрут оптуобустарын элбэтии",
                description=(
                    "Добавление двух дополнительных автобусов на маршруте №2 в утренний и вечерний час пик "
                    "для жителей Гагаринского округа и района аэропорта."
                ),
                description_sah=(
                    "Гагаринскай уокурук уонна аэропорт олохтоохторугар анаан 2 №-дээх маршрукка "
                    "сарсыарда уонна киэһэ 2 эбии оптуобуһу таһаарыахха."
                ),
                latitude=62.083500,
                longitude=129.756800,
                status="voting",
                official_reply="Управлением транспорта прорабатывается корректировка расписания маршрута №2 на зимний период.",
                official_reply_sah="Тырааныспар управлениета кыһыҥҥы кэмҥэ 2 №-дээх маршрут расписаниетын көннөрүүнү көрөр.",
                official_reply_at=now - timedelta(days=2),
                support_count=210,
                created_at=now - timedelta(days=11),
            ),
            # 3. Губинский округ (district_id=3) — completed project #1 with Before/After
            Idea(
                id=3,
                author_user_id=2,
                author_phone=normalize_phone("+79141110001"),
                district_id=3,
                category="housing",
                title="Скамейки для отдыха и регулярная расчистка тротуаров к поликлинике",
                title_sah="Поликлиникаҕа барар суолга олоппостор уонна хаары кэмигэр ыраастааһын",
                description=(
                    "Пожилым жителям Губинского округа тяжело добираться пешком до поликлиники №1 из-за наледи и отсутствия мест для короткого отдыха. "
                    "Просим установить 4 антивандальные скамейки с поручнями и закрепить ежедневную зимнюю расчистку."
                ),
                description_sah=(
                    "Губинскай уокурук аҕам саастаах олохтоохторо 1 №-дээх поликлиникаҕа сатыы тиийэллэригэр хаар уонна олоппос суоҕа мэһэйдиир. "
                    "4 олоппос туруоран, тротуары күн аайы ыраастыырга көрдөһөбүт."
                ),
                latitude=62.044200,
                longitude=129.744100,
                status="completed",
                official_reply="По итогам голосования жителей работы включены в муниципальный контракт. Скамейки установлены, маршрут взят на усиленный контроль АО «Якутдорстрой».",
                official_reply_sah="Олохтоохтор куоластааһыннарын түмүгүнэн олоппостор туруорулуннулар, тротуар «Якутдорстрой» хонтуруолугар ылылынна.",
                official_reply_at=now - timedelta(days=5),
                before_photo_url="/images/gallery-longevity.jpg",
                after_photo_url="/images/hero-dream-city.jpg",
                support_count=92,
                created_at=now - timedelta(days=28),
            ),
            # 4. Октябрьский округ (district_id=4)
            Idea(
                id=4,
                author_user_id=4,
                author_phone=normalize_phone("+79141110003"),
                district_id=4,
                category="accessibility",
                title="Пандусы и тёплый вход в детскую библиотеку на ул. Кулаковского",
                title_sah="Кулаковскай уулуссатыгар оҕо бибилэтиэкэтигэр пандус уонна сылаас киирии",
                description=(
                    "Мамам с колясками и маломобильным посетителям трудно попасть в библиотеку. "
                    "Предлагаем обустроить пологий противоскользящий пандус с поручнями и тепловой завесой."
                ),
                description_sah=(
                    "Кэлээскэлээх ийэлэргэ уонна доруобуйаларынан хааччахтаах дьоҥҥо бибилэтиэкэҕэ киирэргэ ыарахан. "
                    "Халтарыйбат пандус уонна сылаас тамбур оҥоруохха."
                ),
                latitude=62.022900,
                longitude=129.714500,
                status="planned",
                official_reply="Объект включён в программу «Доступная среда» на II квартал 2027 года.",
                official_reply_sah="Эбийиэк 2027 сыл II кыбаарталыгар «Табыгастаах эйгэ» бырагырааматыгар киирдэ.",
                official_reply_at=now - timedelta(days=4),
                support_count=58,
                created_at=now - timedelta(days=14),
            ),
            # 5. Промышленный округ (district_id=5)
            Idea(
                id=5,
                author_user_id=3,
                author_phone=normalize_phone("+79141110002"),
                district_id=5,
                category="roads",
                title="Ливневая канализация и ремонт проезда по ул. 50 лет Советской Армии",
                title_sah="Сэбиэскэй Аармыйа 50 сыла уулуссаҕа уу сүүрэр ситим уонна суол өрөмүөнэ",
                description=(
                    "Весной и после дождей проезжая часть и тротуар вдоль жилых домов полностью затапливаются талой водой. "
                    "Необходимо прочистить и расширить водоотводные лотки и заменить асфальтовое покрытие."
                ),
                description_sah=(
                    "Саас уонна ардах кэнниттэн дьиэлэр аттынааҕы суол ууга барар. "
                    "Уу сүүрэр лотоктары ыраастаан, аспаалы саҥардар наада."
                ),
                latitude=62.061900,
                longitude=129.749500,
                status="in_progress",
                official_reply="Подрядчик приступил к проектированию водоотводных лотков на участке.",
                official_reply_sah="Бэдэрээччит уу сүүрэр лотоктар бырайыактарын оҥорууну саҕалаата.",
                official_reply_at=now - timedelta(days=1),
                support_count=76,
                created_at=now - timedelta(days=19),
            ),
            # 6. Сайсарский округ (district_id=6)
            Idea(
                id=6,
                author_user_id=4,
                author_phone=normalize_phone("+79141110003"),
                district_id=6,
                category="roads",
                title="Безопасный пешеходный переход и освещение у школы в Сайсарах",
                title_sah="Сайсаары оскуолатын аттыгар куттала суох туорааһын уонна сырдатыы",
                description=(
                    "На переходе возле школы №18 слабая подсветка и стёрлась разметка. Утром и вечером школьники переходят дорогу в тумане. "
                    "Необходимо установить Г-образную опору с подсветкой зебры и проекционный знак."
                ),
                description_sah=(
                    "18-с №-дээх оскуола аттынааҕы сатыы туорааһын сырдатыыта мөлтөх. Сарсыарда уонна киэһэ туманнаах кэмҥэ оҕолорго кутталлаах. "
                    "Сырдатар остуолба уонна проекционнай бэлиэ туруорар наада."
                ),
                latitude=62.012400,
                longitude=129.691500,
                status="voting",
                support_count=64,
                created_at=now - timedelta(days=7),
            ),
            # 7. Строительный округ (district_id=7)
            Idea(
                id=7,
                author_user_id=5,
                author_phone=normalize_phone("+79141110007"),
                district_id=7,
                category="sport",
                title="Спортивная воркаут-площадка и освещение в квартале 17",
                title_sah="17-с кыбаарталга воркаут-былаһаакка уонна сырдатыы",
                description=(
                    "Предлагаем обустроить современную площадку с турниками, резиновым покрытием и вечерним освещением "
                    "для молодёжи и семей Строительного округа."
                ),
                description_sah=(
                    "Строительнай уокурук ыччатыгар уонна ыалларыгар анаан турниктаах, эрэһиинэ бүрүөһүннээх "
                    "уонна киэһэ сырдатыылаах былаһаакка оҥоруохха."
                ),
                latitude=62.049800,
                longitude=129.713600,
                status="published",
                support_count=41,
                created_at=now - timedelta(days=6),
            ),
            # 8. Центральный округ (district_id=8) — from app/src/lib/seed-data.ts, completed project #2 with Before/After
            Idea(
                id=8,
                author_user_id=5,
                author_phone=normalize_phone("+79141110007"),
                district_id=8,
                category="ecology",
                title="Озеленение сквера и высадка 45 саженцев берёзы и рябины",
                title_sah="Искибиэри көҕөрдүү уонна 45 хатыҥ, рябина маһын олордуу",
                description=(
                    "Благоустройство общественного пространства в Центральном округе с высадкой 45 зимостойких саженцев "
                    "берёзы и рябины, установкой ограждений и системой полива."
                ),
                description_sah=(
                    "Киин уокурук искибиэригэр тымныыны тулуйар 45 хатыҥ уонна рябина маһын олордуу, "
                    "күрүөлээһин уонна уу кутар систиэмэни оҥоруу."
                ),
                latitude=62.033900,
                longitude=129.733100,
                status="completed",
                official_reply="Работы выполнены МКУ «Служба эксплуатации городского хозяйства»: высажено 45 саженцев берёзы и рябины, установлен полив.",
                official_reply_sah="Үлэлэр толорулуннулар: 45 хатыҥ уонна рябина маһа олордулунна, уу кутар систиэмэ туруорулунна.",
                official_reply_at=now - timedelta(days=8),
                before_photo_url="/images/gallery-craft.jpg",
                after_photo_url="/images/gallery-pingpong.jpg",
                support_count=120,
                created_at=now - timedelta(days=32),
            ),
            # 9. Микрорайон Кангалассы (district_id=9)
            Idea(
                id=9,
                author_user_id=2,
                author_phone=normalize_phone("+79141110001"),
                district_id=9,
                category="transport",
                title="Тёплый павильон ожидания пригородного автобуса в мкр. Кангалассы",
                title_sah="Кангаласс микрооройуонугар оптуобус кэтэһэр сылаас павильон",
                description=(
                    "Жители Кангалассов ежедневно ездят на работу и учёбу в центр Якутска. В -45°C ждать пригородный автобус "
                    "на открытой остановке крайне тяжело. Нужен отапливаемый павильон с расписанием."
                ),
                description_sah=(
                    "Кангаласс олохтоохторо күн аайы куоракка үлэҕэ уонна үөрэххэ бараллар. -45°C тымныыга "
                    "аһаҕас тохтобулга турар ыарахан. Расписаниелаах сылаас павильон наада."
                ),
                latitude=62.353200,
                longitude=129.961400,
                status="published",
                support_count=53,
                created_at=now - timedelta(days=5),
            ),
            # 10. Микрорайон Марха (district_id=10) — pending_moderation for Moderator Tab 1
            Idea(
                id=10,
                author_user_id=3,
                author_phone=normalize_phone("+79141110002"),
                district_id=10,
                category="improvement",
                title="Детская и спортивная площадка в мкр. Марха по ул. Советская",
                title_sah="Марха микрооройуонугар Советскай уулуссаҕа оҕо уонна спорт былаһаакката",
                description=(
                    "В жилом квартале по ул. Советская в Мархе много молодых семей, но ближайшая оборудованная площадка находится в километре. "
                    "Предлагаем обустроить безопасную детскую зону с резиновым покрытием и воркаут-турниками для подростков."
                ),
                description_sah=(
                    "Марха Советскай уулуссатыгар эдэр ыал элбэх, оттон чугас былаһаакка суох. "
                    "Эрэһиинэ бүрүөһүннээх оҕо оонньуур сирин уонна ыччат дьарыктанар турниктарын оҥоруохха."
                ),
                latitude=62.104500,
                longitude=129.740200,
                status="pending_moderation",
                moderation_report={
                    "layer1": {
                        "passed": True,
                        "flags": [],
                        "elapsed_ms": 1.4,
                        "is_possible_duplicate": False,
                        "geo_radius_m": 300,
                        "duplicates": [],
                    },
                    "layer2": {
                        "engine": "rubert-tiny2-toxic-fallback",
                        "toxicity_score": 0.05,
                        "is_toxic": False,
                        "reason": None,
                        "nsfw_engine": "nsfw-local-fallback",
                        "nsfw_score": 0.0,
                        "is_nsfw_flagged": False,
                        "photos_checked": 0,
                    },
                    "layer3": {
                        "engine": "local-fallback",
                        "ai_draft_unavailable": True,
                        "suggested_category": "improvement",
                        "summary": "Предлагается обустроить детскую и воркаут-площадку на ул. Советская в мкр. Марха. Жителям квартала не хватает безопасной зоны отдыха для детей и подростков.",
                        "verdict": "approve",
                        "reason": "Инициатива корректно оформлена, дублей, токсичности и нарушений не выявлено.",
                        "survey_draft": {
                            "question": "Поддерживаете ли вы обустройство детской и спортивной площадки в Мархе на ул. Советская?",
                            "question_sah": "Марха Советскай уулуссатыгар оҕо уонна спорт былаһааккатын оҥорору өйүүгүт дуо?",
                            "options": ["Поддерживаю", "Не поддерживаю", "Воздержался"],
                            "options_sah": ["Өйүүбүн", "Өйөөбөппүн", "Туттуннум"],
                        },
                    },
                },
                support_count=12,
                created_at=now - timedelta(days=1),
            ),
            # 11. Село Маган (district_id=11)
            Idea(
                id=11,
                author_user_id=4,
                author_phone=normalize_phone("+79141110003"),
                district_id=11,
                category="ecology",
                title="Обустройство контейнерной площадки для раздельного сбора в селе Маган",
                title_sah="Маҕан сэлиэнньэтигэр бөҕү арааран хомуйар былаһаакка оҥоруу",
                description=(
                    "Просим установить крытую контейнерную площадку с отсеками для пластика и картона "
                    "возле центральной улицы села Маган, чтобы ветер не разносил отходы."
                ),
                description_sah=(
                    "Маҕан сэлиэнньэтин киин уулуссатын аттыгар пластик уонна хортуон арааран быраҕар "
                    "сабыылаах контейнернай былаһаакка туруоруохха."
                ),
                latitude=62.106200,
                longitude=129.546900,
                status="published",
                support_count=29,
                created_at=now - timedelta(days=8),
            ),
            # 12. Село Пригородный (district_id=12)
            Idea(
                id=12,
                author_user_id=5,
                author_phone=normalize_phone("+79141110007"),
                district_id=12,
                category="housing",
                title="Дополнительное уличное освещение на подходах к остановкам в с. Пригородный",
                title_sah="Пригороднай сэлиэнньэ тохтобулларыгар барар суоллары сырдатыы",
                description=(
                    "В зимний период дороги от частного сектора к автобусным остановкам в селе Пригородный "
                    "почти не освещены. Предлагаем установить 8 светодиодных фонарей."
                ),
                description_sah=(
                    "Пригороднай сэлиэнньэҕэ кыһын чааһынай дьиэлэртэн оптуобус тохтобулларыгар барар "
                    "суоллар хараҥалар. 8 светодиоднай фонарь туруорарга көрдөһөбүт."
                ),
                latitude=61.964800,
                longitude=129.696400,
                status="published",
                support_count=37,
                created_at=now - timedelta(days=9),
            ),
            # 13. Село Табага (district_id=13)
            Idea(
                id=13,
                author_user_id=2,
                author_phone=normalize_phone("+79141110001"),
                district_id=13,
                category="culture",
                title="Оборудование секции настольного тенниса и шахмат в Доме культуры с. Табага",
                title_sah="Табаҕа Култуура дьиэтигэр остуол тенниһин уонна саахымат кулуубун арыйыы",
                description=(
                    "Предлагаем закупить 3 теннисных стола и комплекты для шахматного клуба в Дом культуры "
                    "села Табага для досуга школьников и ветеранов."
                ),
                description_sah=(
                    "Табаҕа Култуура дьиэтигэр оскуола оҕолоругар уонна бэтэрээннэргэ анаан 3 теннис остуолун "
                    "уонна саахымат кэмпилиэктэрин ыларга этии киллэрэбит."
                ),
                latitude=61.825600,
                longitude=129.599200,
                status="published",
                support_count=34,
                created_at=now - timedelta(days=10),
            ),
            # 14. Тулагино-Кильдямский наслег (district_id=14)
            Idea(
                id=14,
                author_user_id=3,
                author_phone=normalize_phone("+79141110002"),
                district_id=14,
                category="roads",
                title="Отсыпка и грейдирование подъездной дороги к детскому саду в Тулагино",
                title_sah="Тулагы уһуйааныгар тиийэр суолу кутуу уонна тэҥнээһин",
                description=(
                    "После дождей на подъезде к детскому саду образуется глубокая колея. "
                    "Просим выполнить щебёночную отсыпку и обустроить безопасную пешеходную дорожку."
                ),
                description_sah=(
                    "Ардах кэнниттэн Тулагы уһуйааныгар тиийэр суол алдьанар. "
                    "Щебень кутан тэҥнииргэ уонна сатыы сылдьар суолу оҥорорго көрдөһөбүт."
                ),
                latitude=62.212100,
                longitude=129.830400,
                status="planned",
                support_count=49,
                created_at=now - timedelta(days=12),
            ),
            # 15. Хатасский наслег (district_id=15) — from app/src/lib/seed-data.ts
            Idea(
                id=15,
                author_user_id=4,
                author_phone=normalize_phone("+79141110003"),
                district_id=15,
                category="transport",
                title="Установка новой тёплой остановки у школы",
                title_sah="Хатас оскуолатын аттыгар саҥа сылаас тохтобул туруоруу",
                description=(
                    "Закрытый отапливаемый павильон с табло прибытия транспорта и USB-зарядкой у школы в Хатасском наслеге "
                    "для защиты детей и жителей от экстремальных морозов."
                ),
                description_sah=(
                    "Хатас нэһилиэгин оскуолатын аттыгар оптуобус кэлэр бириэмэтин көрдөрөр таблолаах "
                    "сылаас тохтобул павильонун туруоруу."
                ),
                latitude=61.908200,
                longitude=129.623100,
                status="voting",
                support_count=412,
                created_at=now - timedelta(days=4),
            ),
            # 16. Центральный округ (district_id=8) — сфера «Предпринимательство» (business)
            Idea(
                id=16,
                author_user_id=5,
                author_phone=normalize_phone("+79141110007"),
                district_id=8,
                category="business",
                title="Павильоны местных фермеров и ремесленников на ул. Лермонтова",
                title_sah="Лермонтов уулуссатыгар олохтоох фермердэр уонна маастардар павильоннара",
                description=(
                    "Предлагаем выделить благоустроенные всесезонные павильоны с единым дизайн-кодом "
                    "для фермеров, мастеров народных промыслов и малого бизнеса Якутска."
                ),
                description_sah=(
                    "Дьокуускай олохтоох фермердэригэр, уус-уран маастардарыгар уонна кыра урбааҥҥа "
                    "сылы быһа үлэлиир тупсаҕай павильоннары арыйарга этии киллэрэбит."
                ),
                latitude=62.027800,
                longitude=129.718500,
                status="voting",
                support_count=68,
                created_at=now - timedelta(days=3),
            ),
            # 17. Октябрьский округ (district_id=4) — сфера «Образование и молодёжь» (education)
            Idea(
                id=17,
                author_phone=normalize_phone("+79141110008"),
                district_id=4,
                category="education",
                title="Открытая молодёжная мастерская и коворкинг для школьников и студентов",
                title_sah="Оскуола оҕолоругар уонна устудьуоннарга аналлаах аһаҕас ыччат мастарыскыайа уонна коворкинг",
                description=(
                    "Создание тёплого общественного пространства для кружков робототехники, "
                    "подготовки проектов и командной работы школьников и студентов Якутска."
                ),
                description_sah=(
                    "Дьокуускай оскуолатын оҕолоро уонна устудьуоннар робототехника куруһуоктарыгар "
                    "дьарыктаналларыгар, бырайыактары оҥороллоругар аналлаах сылаас коворкинг-эйгэ тэрийии."
                ),
                latitude=62.018500,
                longitude=129.710500,
                status="published",
                support_count=45,
                created_at=now - timedelta(days=2),
            ),
            # 18. Строительный округ (district_id=7) — сфера «Здравоохранение и социальная поддержка» (social)
            Idea(
                id=18,
                author_phone=normalize_phone("+79141110009"),
                district_id=7,
                category="social",
                title="Удобная запись и тёплая зона ожидания у городской поликлиники",
                title_sah="Куорат поликлиникатыгар табыгастаах сурутуу уонна сылаас кэтэһэр сир",
                description=(
                    "Оборудование тёплого тамбура, электронной очереди и мест для пожилых пациентов "
                    "и семей с детьми в поликлинике Строительного округа."
                ),
                description_sah=(
                    "Строительнай уокурук поликлиникатыгар аҕам саастаах ыалдьааччыларга уонна "
                    "оҕолоох ыалларга аналлаах сылаас тамбур, электроннай уочарат тэрийии."
                ),
                latitude=62.054100,
                longitude=129.721400,
                status="voting",
                support_count=62,
                created_at=now - timedelta(days=2),
            ),
            # 19. Центральный округ (district_id=8) — сфера «Городские сервисы и безопасность» (safety)
            Idea(
                id=19,
                author_phone=normalize_phone("+79141110010"),
                district_id=8,
                category="safety",
                title="Умные кнопки вызова помощи и видеонаблюдение на набережной и в скверах",
                title_sah="Куорат кытылыгар уонна искибиэрдэргэ көмө ыҥырар кнопкалар уонна видеонаблюдение",
                description=(
                    "Установка стоек экстренной связи «Гражданин — полиция», яркой подсветки "
                    "и камер обзора в скверах и на прогулочных маршрутах Центрального округа."
                ),
                description_sah=(
                    "Киин уокурук искибиэрдэригэр уонна дьон күүлэйдиир сирдэригэр суһал көмө ыҥырар сибээс, "
                    "сырдатыы уонна видеокамералары туруоруу."
                ),
                latitude=62.036800,
                longitude=129.740500,
                status="published",
                support_count=55,
                created_at=now - timedelta(days=2),
            ),
        ]
        db.add_all(ideas)
        await db.flush()

    # 4. Seed Survey #1 (protected!) + 2 active + 2 completed with Before/After & Official Decisions
    existing_surveys = (await db.execute(select(func.count(Survey.id)))).scalar_one()
    if existing_surveys == 0:
        s1 = _load_json("example_survey_Yakutsk.json")
        now = datetime.now(timezone.utc)

        option_sah = {
            "Поддерживаю": "Өйүүбүн",
            "Не поддерживаю": "Өйөөбөппүн",
            "Воздержался": "Туттуннум",
        }

        survey1 = Survey(
            id=s1["id"],
            idea_id=s1["idea_id"],
            district_id=1,
            category="housing",
            question=s1["question"],
            question_sah="Автодорожнай уул., 12 дьиэ тиэргэнигэр 3 фонарь туруорары өйүүгүт дуо?",
            description=s1["description"],
            description_sah="Олохтоох көҕүлээһининэн куоластааһын. Үгүс өттө өйөөтөҕүнэ — 2027 сыллааҕы үлэ былааныгар киириэҕэ.",
            is_protected=True,
            status=s1["status"],
            implementation_status="planned",
            decision_text="Идёт сбор голосов жителей. При поддержке большинства объект включается в план работ 2027 года.",
            decision_text_sah="Олохтоохтор куоластааһыннара бара турар. Үгүстэр өйөөтөхтөрүнэ 2027 сыл былааныгар киириэҕэ.",
            starts_at=datetime.fromisoformat(s1["starts_at"]),
            ends_at=datetime.fromisoformat(s1["ends_at"]),
            options=[
                SurveyOption(
                    id=opt["id"],
                    text=opt["text"],
                    text_sah=option_sah.get(opt["text"], opt["text"]),
                )
                for opt in s1["options"]
            ],
        )

        # Survey #2: active, 0 pre-seeded votes (clean for demos and anti-fraud tests)
        survey2 = Survey(
            id=2,
            idea_id=15,
            district_id=15,
            category="transport",
            question="Нужна ли новая тёплая остановка у школы в Хатасском наслеге?",
            question_sah="Хатас оскуолатын аттыгар саҥа сылаас тохтобул наада дуо?",
            description="Выберите приоритетный вариант благоустройства остановочного пункта в Хатасском наслеге.",
            description_sah="Хатас нэһилиэгэр тохтобулу тупсарыы көрүҥүн талыҥ.",
            is_protected=False,
            status="active",
            implementation_status="planned",
            starts_at=now - timedelta(days=4),
            ends_at=now + timedelta(days=18),
            options=[
                SurveyOption(text="Да, установить тёплый павильон с табло", text_sah="Ээх, таблолаах сылаас павильон туруорар наада"),
                SurveyOption(text="Достаточно отремонтировать текущий навес", text_sah="Баар тохтобулу өрөмүөннүүр сөп"),
                SurveyOption(text="Воздержался", text_sah="Туттуннум"),
            ],
        )

        survey3 = Survey(
            id=3,
            idea_id=6,
            district_id=6,
            category="roads",
            question="Поддерживаете ли вы установку проекционного освещения перехода у школы №18?",
            question_sah="18 №-дээх оскуола аттыгар сырдатыллыбыт туорааһын оҥорору өйүүгүт дуо?",
            description="Опрос жителей Сайсарского округа по программе «Безопасная дорога в школу».",
            description_sah="«Оскуолаҕа куттала суох суол» бырагырааманан Сайсаары олохтоохторун куоластааһыннара.",
            is_protected=False,
            status="active",
            implementation_status="planned",
            starts_at=now - timedelta(days=3),
            ends_at=now + timedelta(days=14),
            options=[
                SurveyOption(text="Поддерживаю", text_sah="Өйүүбүн"),
                SurveyOption(text="Не поддерживаю", text_sah="Өйөөбөппүн"),
                SurveyOption(text="Нужен дополнительный светофор", text_sah="Эбии светофор наада"),
            ],
        )

        # Completed Survey #4 with Before/After photos (Губинский округ)
        survey4 = Survey(
            id=4,
            idea_id=3,
            district_id=3,
            category="housing",
            question="Одобряете ли вы установку скамеек и усиленную расчистку тротуара к поликлинике №1?",
            question_sah="1 №-дээх поликлиникаҕа барар суолга олоппос туруорары уонна хаары ыраастааһыны өйүүгүт дуо?",
            description="Завершённое голосование жителей Губинского округа. Результаты переданы в ОА г. Якутска.",
            description_sah="Губинскай уокурук олохтоохторун түмүктэммит куоластааһыннара.",
            is_protected=False,
            status="closed",
            implementation_status="completed",
            decision_text=(
                "Решение Окружной администрации г. Якутска от 20.11.2026: установлено 4 скамейки с поручнями на подходе "
                "к поликлинике №1, маршрут включён в первоочередной утренний график расчистки снега."
            ),
            decision_text_sah=(
                "Дьокуускай куорат Дьаһалтатын быһаарыыта (20.11.2026): 1 №-дээх поликлиникаҕа тиийэр суолга 4 олоппос "
                "туруорулунна, хаары сарсыардааҥҥы бастакы уочараттаах ыраастааһын кыраапыгар киллэрилиннэ."
            ),
            before_photo_url="/images/gallery-longevity.jpg",
            after_photo_url="/images/hero-dream-city.jpg",
            starts_at=now - timedelta(days=25),
            ends_at=now - timedelta(days=6),
            options=[
                SurveyOption(text="Поддерживаю", text_sah="Өйүүбүн"),
                SurveyOption(text="Не поддерживаю", text_sah="Өйөөбөппүн"),
                SurveyOption(text="Воздержался", text_sah="Туттуннум"),
            ],
        )

        # Completed Survey #5 with Before/After photos (Центральный округ)
        survey5 = Survey(
            id=5,
            idea_id=8,
            district_id=8,
            category="ecology",
            question="Поддерживаете ли вы озеленение сквера и высадку 45 саженцев берёзы и рябины в Центральном округе?",
            question_sah="Киин уокурук искибиэригэр 45 хатыҥ уонна рябина маһын олордууну өйүүгүт дуо?",
            description="Итоги экологической инициативы жителей Центрального округа Якутска.",
            description_sah="Киин уокурук олохтоохторун экологическай көҕүлээһинин түмүгэ.",
            is_protected=False,
            status="closed",
            implementation_status="completed",
            decision_text=(
                "Решение ОА г. Якутска: проект полностью реализован. Высажено 45 саженцев берёзы и рябины, "
                "обустроены приствольные ограждения и полив."
            ),
            decision_text_sah=(
                "Дьокуускай куорат Дьаһалтатын быһаарыыта: бырайыак толору олоххо киирдэ. "
                "45 хатыҥ уонна рябина маһа олордулунна."
            ),
            before_photo_url="/images/gallery-craft.jpg",
            after_photo_url="/images/gallery-pingpong.jpg",
            starts_at=now - timedelta(days=30),
            ends_at=now - timedelta(days=9),
            options=[
                SurveyOption(text="Поддерживаю", text_sah="Өйүүбүн"),
                SurveyOption(text="Не поддерживаю", text_sah="Өйөөбөппүн"),
                SurveyOption(text="Воздержался", text_sah="Туттуннум"),
            ],
        )

        db.add_all([survey1, survey2, survey3, survey4, survey5])
        await db.flush()

        s4_opts = survey4.options
        s5_opts = survey5.options
        oid1 = "urn:esia:sbj_id:1000001001"
        oid3 = "urn:esia:sbj_id:1000001003"
        oid4 = "urn:esia:sbj_id:1000001007"

        db.add_all(
            [
                Vote(
                    survey_id=1,
                    option_id=1,
                    user_id=2,
                    district_id=1,
                    receipt_code=generate_receipt_code(1),
                    phone_normalized=normalize_phone("+79141110001"),
                    masked_phone=mask_phone("+79141110001"),
                    esia_oid=oid1,
                    masked_esia_oid=mask_esia_oid(oid1),
                    created_at=now - timedelta(days=2),
                ),
                Vote(
                    survey_id=1,
                    option_id=1,
                    user_id=3,
                    district_id=2,
                    receipt_code=generate_receipt_code(1),
                    phone_normalized=normalize_phone("+79141110002"),
                    masked_phone=mask_phone("+79141110002"),
                    created_at=now - timedelta(days=1, hours=5),
                ),
                Vote(
                    survey_id=1,
                    option_id=2,
                    district_id=3,
                    receipt_code=generate_receipt_code(1),
                    phone_normalized=normalize_phone("+79141110004"),
                    masked_phone=mask_phone("+79141110004"),
                    created_at=now - timedelta(hours=18),
                ),
                Vote(
                    survey_id=1,
                    option_id=1,
                    user_id=4,
                    district_id=4,
                    receipt_code=generate_receipt_code(1),
                    phone_normalized=normalize_phone("+79141110003"),
                    masked_phone=mask_phone("+79141110003"),
                    esia_oid=oid3,
                    masked_esia_oid=mask_esia_oid(oid3),
                    created_at=now - timedelta(hours=8),
                ),
                Vote(
                    survey_id=4,
                    option_id=s4_opts[0].id,
                    user_id=2,
                    district_id=3,
                    receipt_code=generate_receipt_code(4),
                    phone_normalized=normalize_phone("+79141110001"),
                    masked_phone=mask_phone("+79141110001"),
                    esia_oid=oid1,
                    masked_esia_oid=mask_esia_oid(oid1),
                    created_at=now - timedelta(days=15),
                ),
                Vote(
                    survey_id=4,
                    option_id=s4_opts[0].id,
                    user_id=3,
                    district_id=3,
                    receipt_code=generate_receipt_code(4),
                    phone_normalized=normalize_phone("+79141110002"),
                    masked_phone=mask_phone("+79141110002"),
                    created_at=now - timedelta(days=14),
                ),
                Vote(
                    survey_id=4,
                    option_id=s4_opts[0].id,
                    district_id=8,
                    receipt_code=generate_receipt_code(4),
                    phone_normalized=normalize_phone("+79141110005"),
                    masked_phone=mask_phone("+79141110005"),
                    created_at=now - timedelta(days=12),
                ),
                Vote(
                    survey_id=4,
                    option_id=s4_opts[2].id,
                    district_id=1,
                    receipt_code=generate_receipt_code(4),
                    phone_normalized=normalize_phone("+79141110006"),
                    masked_phone=mask_phone("+79141110006"),
                    created_at=now - timedelta(days=10),
                ),
                Vote(
                    survey_id=5,
                    option_id=s5_opts[0].id,
                    user_id=5,
                    district_id=8,
                    receipt_code=generate_receipt_code(5),
                    phone_normalized=normalize_phone("+79141110007"),
                    masked_phone=mask_phone("+79141110007"),
                    esia_oid=oid4,
                    masked_esia_oid=mask_esia_oid(oid4),
                    created_at=now - timedelta(days=20),
                ),
                Vote(
                    survey_id=5,
                    option_id=s5_opts[0].id,
                    user_id=4,
                    district_id=4,
                    receipt_code=generate_receipt_code(5),
                    phone_normalized=normalize_phone("+79141110003"),
                    masked_phone=mask_phone("+79141110003"),
                    esia_oid=oid3,
                    masked_esia_oid=mask_esia_oid(oid3),
                    created_at=now - timedelta(days=19),
                ),
            ]
        )

        # Seed 1 rejected duplicate attempt so Audit DB tab immediately demonstrates anti-fraud
        db.add(
            VoteAuditAttempt(
                survey_id=1,
                masked_phone=mask_phone("+79141110001"),
                masked_esia_oid=mask_esia_oid(oid1),
                reason="duplicate_phone",
                created_at=now - timedelta(hours=4),
            )
        )

        # Seed initial PointEvents matching citizen point totals
        db.add_all(
            [
                PointEvent(user_id=2, event_type="idea_approved", points=10, entity_id=1, created_at=now - timedelta(days=20)),
                PointEvent(user_id=2, event_type="idea_approved", points=10, entity_id=3, created_at=now - timedelta(days=26)),
                PointEvent(user_id=2, event_type="idea_approved", points=10, entity_id=9, created_at=now - timedelta(days=5)),
                PointEvent(user_id=2, event_type="idea_approved", points=10, entity_id=13, created_at=now - timedelta(days=10)),
                PointEvent(user_id=2, event_type="idea_planned", points=25, entity_id=3, created_at=now - timedelta(days=18)),
                PointEvent(user_id=2, event_type="idea_completed", points=50, entity_id=3, created_at=now - timedelta(days=5)),
                PointEvent(user_id=2, event_type="vote_cast", points=2, entity_id=1, created_at=now - timedelta(days=2)),
                PointEvent(user_id=2, event_type="vote_cast", points=2, entity_id=4, created_at=now - timedelta(days=15)),
                PointEvent(user_id=5, event_type="idea_approved", points=10, entity_id=8, created_at=now - timedelta(days=30)),
                PointEvent(user_id=5, event_type="idea_planned", points=25, entity_id=8, created_at=now - timedelta(days=22)),
                PointEvent(user_id=5, event_type="idea_completed", points=50, entity_id=8, created_at=now - timedelta(days=8)),
                PointEvent(user_id=5, event_type="vote_cast", points=2, entity_id=5, created_at=now - timedelta(days=20)),
                PointEvent(user_id=3, event_type="idea_approved", points=10, entity_id=2, created_at=now - timedelta(days=11)),
                PointEvent(user_id=3, event_type="idea_approved", points=10, entity_id=5, created_at=now - timedelta(days=19)),
                PointEvent(user_id=3, event_type="idea_approved", points=10, entity_id=14, created_at=now - timedelta(days=12)),
                PointEvent(user_id=3, event_type="idea_planned", points=25, entity_id=14, created_at=now - timedelta(days=11)),
                PointEvent(user_id=3, event_type="vote_cast", points=2, entity_id=1, created_at=now - timedelta(days=1)),
                PointEvent(user_id=3, event_type="vote_cast", points=2, entity_id=4, created_at=now - timedelta(days=14)),
                PointEvent(user_id=4, event_type="idea_approved", points=10, entity_id=4, created_at=now - timedelta(days=14)),
                PointEvent(user_id=4, event_type="idea_approved", points=10, entity_id=6, created_at=now - timedelta(days=7)),
                PointEvent(user_id=4, event_type="idea_planned", points=25, entity_id=4, created_at=now - timedelta(days=4)),
                PointEvent(user_id=4, event_type="vote_cast", points=2, entity_id=1, created_at=now - timedelta(hours=8)),
            ]
        )

    # 5. Seed comments (published + 1 flagged pending_moderation for Moderator Tab 2)
    existing_comments = (await db.execute(select(func.count(Comment.id)))).scalar_one()
    if existing_comments == 0:
        now = datetime.now(timezone.utc)
        db.add_all(
            [
                Comment(
                    idea_id=1,
                    author_user_id=3,
                    author_name="Николай Петров",
                    body="Полностью поддерживаю! Вечером с ребёнком из садика идём буквально на ощупь.",
                    body_sah="Толору өйүүбүн! Киэһэ оҕону уһуйаантан илдьэн иһэн хараҥаҕа сылдьабыт.",
                    status="published",
                    toxicity_score=0.05,
                    created_at=now - timedelta(days=2),
                ),
                Comment(
                    idea_id=15,
                    author_user_id=4,
                    author_name="Айтал Егоров",
                    body="Очень нужно, особенно для школьников Хатассов в январские морозы.",
                    body_sah="Наһаа наада, ордук тохсунньу тымныытыгар Хатас оҕолоругар.",
                    status="published",
                    toxicity_score=0.05,
                    created_at=now - timedelta(days=1),
                ),
                Comment(
                    idea_id=1,
                    author_name="Анонимный пользователь",
                    body="Вы все идиоты, заходите в телеграм канал быстрый заработок https://spam.example",
                    status="pending_moderation",
                    toxicity_score=0.98,
                    moderation_reason="Обнаружена ненормативная или оскорбительная лексика",
                    created_at=now - timedelta(hours=3),
                ),
            ]
        )

    await sync_postgres_sequences(db)
    await db.commit()


async def sync_postgres_sequences(db: AsyncSession) -> None:
    """Advance PostgreSQL SERIAL sequences after explicit-id seed inserts."""
    dialect = db.bind.dialect.name if db.bind is not None else "sqlite"
    if dialect != "postgresql":
        return
    for table in ("districts", "users", "ideas", "surveys"):
        await db.execute(
            text(
                f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), "
                f"COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM {table}"
            )
        )
