// Six product chapters. Device screens are captures of the real responsive app.
export type Copy = readonly [en: string, uz: string, ru: string]
export type TourStep = { title: Copy; body: Copy }
export type TourFeature = {
  id: string; label: Copy; kicker: Copy; title: Copy; body: Copy
  image: string; phoneImage: string; address: string; alt: Copy; route: string
  laptopScreen: Copy; phoneScreen: Copy; steps: TourStep[]
}

export const tourFeatures: TourFeature[] = [
  {
    "id": "dashboard",
    "route": "/register",
    "image": "/assets/landing/dashboard-ivygoo-v2.jpg?v=20261129-arctic",
    "address": "ivygoo.com/dashboard",
    "label": [
      "Dashboard",
      "Boshqaruv paneli",
      "Панель"
    ],
    "kicker": [
      "YOUR COMMAND CENTER",
      "SIZNING BOSHQARUV MARKAZINGIZ",
      "ВАШ ЦЕНТР УПРАВЛЕНИЯ"
    ],
    "title": [
      "See your whole preparation on one screen.",
      "Butun tayyorgarligingiz bitta ekranda.",
      "Вся подготовка на одном экране."
    ],
    "body": [
      "Targets, weekly rhythm, scores and rank stay together, so every session starts with a clear next step.",
      "Maqsadlar, haftalik ritm, ballar va reyting bir joyda — har bir mashg‘ulot aniq keyingi qadam bilan boshlanadi.",
      "Цели, недельный ритм, баллы и рейтинг собраны вместе — каждое занятие начинается с понятного следующего шага."
    ],
    "alt": [
      "Ivygoo learning dashboard with target progress, weekly activity and leaderboard",
      "Maqsad, haftalik faollik va reyting ko‘rsatilgan Ivygoo boshqaruv paneli",
      "Панель Ivygoo с прогрессом к цели, недельной активностью и рейтингом"
    ],
    "steps": [
      {
        "title": [
          "Target ring",
          "Maqsad halqasi",
          "Кольцо цели"
        ],
        "body": [
          "See how close you are to your IELTS and SAT goals.",
          "IELTS va SAT maqsadingizga qanchalik yaqinligingizni ko‘ring.",
          "Видно, насколько вы близки к целям IELTS и SAT."
        ]
      },
      {
        "title": [
          "Live stats",
          "Jonli statistika",
          "Живая статистика"
        ],
        "body": [
          "Study time, completed practice, average score and rank.",
          "O‘qish vaqti, bajarilgan mashqlar, o‘rtacha ball va o‘rin.",
          "Время занятий, выполненная практика, средний балл и место."
        ]
      },
      {
        "title": [
          "Weekly rhythm",
          "Haftalik ritm",
          "Недельный ритм"
        ],
        "body": [
          "A daily chart shows how consistently you study.",
          "Kunlik grafik qanchalik muntazam o‘qiyotganingizni ko‘rsatadi.",
          "Дневной график показывает, насколько регулярно вы учитесь."
        ]
      },
      {
        "title": [
          "Leaderboard",
          "Reyting",
          "Рейтинг"
        ],
        "body": [
          "Compare XP with learners preparing beside you.",
          "Siz bilan birga tayyorlanayotganlar bilan XPni solishtiring.",
          "Сравнивайте XP с теми, кто готовится рядом с вами."
        ]
      }
    ],
    "phoneImage": "/assets/landing/devices/dashboard-phone.jpg",
    "phoneScreen": [
      "Your progress",
      "Natijalaringiz",
      "Ваш прогресс"
    ],
    "laptopScreen": [
      "Learning dashboard",
      "Boshqaruv paneli",
      "Панель подготовки"
    ]
  },
  {
    "id": "ielts",
    "route": "/ielts/tests",
    "image": "/assets/landing/listening.webp?v=20261129-arctic",
    "address": "ivygoo.com/ielts/listening",
    "label": [
      "IELTS",
      "IELTS",
      "IELTS"
    ],
    "kicker": [
      "FOUR SKILLS. ONE WORKSPACE.",
      "TO‘RT KO‘NIKMA. BITTA PLATFORMA.",
      "ЧЕТЫРЕ НАВЫКА. ОДНА ПЛАТФОРМА."
    ],
    "title": [
      "Listen on your laptop. Read on your phone.",
      "Noutbukda tinglang. Telefonda o‘qing.",
      "Слушайте на ноутбуке. Читайте на телефоне."
    ],
    "body": [
      "Listening, Reading, Writing and Speaking, with 35 complete IELTS mocks. Practise on the screen that suits your day, then review your answers and results.",
      "Listening, Reading, Writing va Speaking hamda 35 ta to‘liq IELTS mock. Kuningizga mos qurilmada mashq qiling, so‘ng javob va natijalaringizni tahlil qiling.",
      "Listening, Reading, Writing и Speaking, а также 35 полных пробных IELTS. Практикуйтесь на удобном устройстве, затем разбирайте ответы и результаты."
    ],
    "alt": [
      "IELTS Listening test with audio bar and note completion questions",
      "Audio va bo‘sh joy to‘ldirish savollari bilan IELTS Listening testi",
      "Тест IELTS Listening с аудио и заполнением пропусков"
    ],
    "steps": [
      {
        "title": [
          "Continuous audio",
          "Uzluksiz audio",
          "Непрерывное аудио"
        ],
        "body": [
          "The recording plays straight through, just like the exam.",
          "Yozuv imtihondagidek boshidan oxirigacha ijro etiladi.",
          "Запись звучит без остановок, как на экзамене."
        ]
      },
      {
        "title": [
          "Split passage view",
          "Ikki panelli ko‘rinish",
          "Разделённый экран"
        ],
        "body": [
          "Read and highlight while the answers stay in sight.",
          "Javoblarni ko‘z oldida saqlagan holda o‘qing va belgilang.",
          "Читайте и выделяйте, не теряя ответы из виду."
        ]
      },
      {
        "title": [
          "Writing & Speaking feedback",
          "Writing va Speaking tahlili",
          "Обратная связь по Writing и Speaking"
        ],
        "body": [
          "Write responses or record your speaking, then review criteria-based AI feedback and estimated bands.",
          "Yozma javob yoki nutqingizni yozib oling, so‘ng AI mezonlar bo‘yicha bergan tahlil va taxminiy bandlarni ko‘ring.",
          "Пишите ответы или записывайте речь, затем изучайте обратную связь AI по критериям и примерные баллы."
        ]
      },
      {
        "title": [
          "35 full mocks",
          "35 ta to‘liq mock",
          "35 полных пробников"
        ],
        "body": [
          "Rehearse all four skills in exam order. Keep your results together and return to the answers that need work.",
          "To‘rtta ko‘nikmani imtihon tartibida bajaring. Natijalarni bir joyda saqlang va qiyin savollarga qayting.",
          "Проходите четыре навыка в порядке экзамена. Сохраняйте результаты вместе и возвращайтесь к сложным вопросам."
        ]
      }
    ],
    "phoneImage": "/assets/landing/devices/ielts-reading-phone.jpg",
    "phoneScreen": [
      "IELTS Reading",
      "IELTS Reading",
      "IELTS Reading"
    ],
    "laptopScreen": [
      "IELTS Listening",
      "IELTS Listening",
      "IELTS Listening"
    ]
  },
  {
    "id": "sat",
    "route": "/sat/mocks",
    "image": "/assets/landing/sat-run.webp?v=20261129-arctic",
    "address": "ivygoo.com/sat/mock",
    "label": [
      "Digital SAT",
      "Digital SAT",
      "Digital SAT"
    ],
    "kicker": [
      "DIGITAL SAT",
      "DIGITAL SAT",
      "DIGITAL SAT"
    ],
    "title": [
      "A Bluebook-style runner for the real thing.",
      "Haqiqiy imtihon uchun Bluebook uslubidagi muhit.",
      "Среда в стиле Bluebook для настоящего экзамена."
    ],
    "body": [
      "Reading & Writing and Math modules with the layout, tools and timing you will meet on test day — plus 40 full mocks and a question bank.",
      "Reading & Writing va Math modullari imtihon kunidagi ko‘rinish, vositalar va vaqt bilan — hamda 40 ta to‘liq mock va savollar banki.",
      "Модули Reading & Writing и Math с тем же интерфейсом, инструментами и таймингом, что и на экзамене, плюс 40 пробников и банк вопросов."
    ],
    "alt": [
      "Digital SAT Reading and Writing question in a Bluebook-style runner",
      "Bluebook uslubidagi muhitda Digital SAT savoli",
      "Вопрос Digital SAT в среде в стиле Bluebook"
    ],
    "steps": [
      {
        "title": [
          "Module timer",
          "Modul taymeri",
          "Таймер модуля"
        ],
        "body": [
          "Hide or show the clock, just like Bluebook.",
          "Soatni Bluebookdagidek yashiring yoki ko‘rsating.",
          "Скрывайте или показывайте часы, как в Bluebook."
        ]
      },
      {
        "title": [
          "Mark for review",
          "Ko‘rib chiqish belgisi",
          "Отметка для проверки"
        ],
        "body": [
          "Flag questions and return before the module ends.",
          "Savollarni belgilang va modul tugashidan oldin qayting.",
          "Отмечайте вопросы и возвращайтесь до конца модуля."
        ]
      },
      {
        "title": [
          "Answer choices",
          "Javob variantlari",
          "Варианты ответа"
        ],
        "body": [
          "Clean, readable choices with instant checks in practice.",
          "Aniq variantlar va mashq rejimida darhol tekshiruv.",
          "Чёткие варианты и мгновенная проверка в практике."
        ]
      },
      {
        "title": [
          "Highlights & notes",
          "Belgilash va eslatmalar",
          "Выделения и заметки"
        ],
        "body": [
          "Annotate passages while you work.",
          "Ishlash davomida matnga izoh qoldiring.",
          "Делайте пометки в тексте по ходу работы."
        ]
      }
    ],
    "phoneImage": "/assets/landing/devices/sat-phone.jpg",
    "phoneScreen": [
      "Digital SAT library",
      "Digital SAT kutubxonasi",
      "Библиотека Digital SAT"
    ],
    "laptopScreen": [
      "Adaptive SAT practice",
      "Adaptiv SAT mashqi",
      "Адаптивная практика SAT"
    ]
  },
  {
    "id": "admission",
    "route": "/admission/universities",
    "image": "/assets/landing/universities-ivygoo.jpg?v=20261129-arctic",
    "address": "ivygoo.com/admission",
    "label": [
      "Admission",
      "Admission",
      "Поступление"
    ],
    "kicker": [
      "UNIVERSITY ADMISSIONS",
      "UNIVERSITETGA QABUL",
      "ПОСТУПЛЕНИЕ В УНИВЕРСИТЕТ"
    ],
    "title": [
      "From your score to your shortlist.",
      "Balingizdan — universitetlar ro‘yxatigacha.",
      "От балла — к списку университетов."
    ],
    "body": [
      "Explore 1,506 universities with QS 2027 ranking context, IELTS requirements and living budgets, then follow 30 guided lessons.",
      "QS 2027 reytingi, IELTS talablari va yashash xarajatlari bilan 1 506 ta universitetni o‘rganing, so‘ng 30 ta yo‘riqnoma darsni o‘ting.",
      "Изучайте 1 506 университетов с рейтингом QS 2027, требованиями IELTS и бюджетом, затем проходите 30 уроков."
    ],
    "alt": [
      "University catalog with search, filters and QS rank cards",
      "Qidiruv, filtrlar va QS reyting kartalari bilan universitetlar katalogi",
      "Каталог университетов с поиском, фильтрами и рейтингом QS"
    ],
    "steps": [
      {
        "title": [
          "Search",
          "Qidiruv",
          "Поиск"
        ],
        "body": [
          "Find any university by name.",
          "Istalgan universitetni nomi bo‘yicha toping.",
          "Найдите любой университет по названию."
        ]
      },
      {
        "title": [
          "Smart filters",
          "Aqlli filtrlar",
          "Умные фильтры"
        ],
        "body": [
          "Filter by country, budget, IELTS and QS rank.",
          "Davlat, byudjet, IELTS va QS reyting bo‘yicha saralang.",
          "Страна, бюджет, IELTS и рейтинг QS."
        ]
      },
      {
        "title": [
          "QS rank",
          "QS reytingi",
          "Рейтинг QS"
        ],
        "body": [
          "Ranking context on every university card.",
          "Har bir universitet kartasida reyting.",
          "Рейтинг на каждой карточке."
        ]
      },
      {
        "title": [
          "Your fit",
          "Sizga mosligi",
          "Ваше соответствие"
        ],
        "body": [
          "See how each university matches your profile.",
          "Har bir universitet profilingizga qanchalik mosligini ko‘ring.",
          "Насколько университет подходит вашему профилю."
        ]
      }
    ],
    "phoneImage": "/assets/landing/devices/admission-phone.jpg",
    "phoneScreen": [
      "University discovery",
      "Universitetlar tanlovi",
      "Поиск университетов"
    ],
    "laptopScreen": [
      "Admission hub",
      "Admission markazi",
      "Центр поступления"
    ]
  },
  {
    "id": "vocabulary",
    "route": "/vocabulary",
    "image": "/assets/landing/vocab-ivygoo.jpg?v=20261129-arctic",
    "address": "ivygoo.com/vocabulary",
    "label": [
      "Vocabulary",
      "Lug‘at",
      "Словарь"
    ],
    "kicker": [
      "VOCABULARY ARENA",
      "LUG‘AT ARENASI",
      "АРЕНА СЛОВАРЯ"
    ],
    "title": [
      "Thousands of words, learned in context.",
      "Minglab so‘zlar — kontekst ichida.",
      "Тысячи слов — в контексте."
    ],
    "body": [
      "5,028 IELTS and SAT terms matched to real tests and articles, practised with flashcards, matching, quizzes and typing drills.",
      "Haqiqiy test va maqolalarga bog‘langan 5 028 ta IELTS va SAT so‘zi: kartochka, moslashtirish, quiz va yozish mashqlari.",
      "5 028 терминов IELTS и SAT, привязанных к тестам и статьям: карточки, сопоставление, квизы и набор текста."
    ],
    "alt": [
      "Vocabulary arena with IELTS, SAT, articles and personal tracks",
      "IELTS, SAT, maqolalar va shaxsiy treklar bilan lug‘at arenasi",
      "Арена словаря с треками IELTS, SAT, статей и личным"
    ],
    "steps": [
      {
        "title": [
          "Total terms",
          "Jami so‘zlar",
          "Всего терминов"
        ],
        "body": [
          "See how much vocabulary is waiting for you.",
          "Sizni qancha so‘z kutayotganini ko‘ring.",
          "Сколько слов вас ждёт."
        ]
      },
      {
        "title": [
          "IELTS track",
          "IELTS treki",
          "Трек IELTS"
        ],
        "body": [
          "Words matched to every test, passage and topic.",
          "Har bir test, matn va mavzuga mos so‘zlar.",
          "Слова для каждого теста, текста и темы."
        ]
      },
      {
        "title": [
          "SAT track",
          "SAT treki",
          "Трек SAT"
        ],
        "body": [
          "40 mocks with 20 challenging words per module.",
          "40 ta mock, har modulda 20 ta qiyin so‘z.",
          "40 пробников, по 20 сложных слов на модуль."
        ]
      },
      {
        "title": [
          "My Words",
          "Mening so‘zlarim",
          "Мои слова"
        ],
        "body": [
          "Save any word and review it anywhere.",
          "Istalgan so‘zni saqlang va istalgan joyda takrorlang.",
          "Сохраняйте любое слово и повторяйте где угодно."
        ]
      }
    ],
    "phoneImage": "/assets/landing/devices/vocabulary-phone.jpg",
    "phoneScreen": [
      "Vocabulary library",
      "Lug‘at kutubxonasi",
      "Библиотека слов"
    ],
    "laptopScreen": [
      "Test vocabulary",
      "Test lug‘ati",
      "Лексика тестов"
    ]
  },
  {
    "id": "speaking-zone",
    "label": [
      "Speaking Zone",
      "Speaking Zone",
      "Speaking Zone"
    ],
    "kicker": [
      "MAKE ENGLISH A CONVERSATION",
      "INGLIZCHANI SUHBATGA AYLANTIRING",
      "ПРЕВРАТИТЕ АНГЛИЙСКИЙ В ОБЩЕНИЕ"
    ],
    "title": [
      "A real conversation is one connection away.",
      "Haqiqiy suhbat bir ulanish narida.",
      "До настоящего разговора — одно подключение."
    ],
    "body": [
      "Find a partner, invite a friend or open a voice room. Practise speaking and listening with other learners from your laptop or phone.",
      "Hamkor toping, do‘stingizni taklif qiling yoki ovozli xona oching. Noutbuk yoki telefon orqali boshqa o‘rganuvchilar bilan gapirish va tinglashni mashq qiling.",
      "Найдите партнёра, пригласите друга или откройте голосовую комнату. Практикуйте разговор и аудирование с другими учащимися на ноутбуке или телефоне."
    ],
    "image": "/assets/landing/devices/speaking-zone-laptop.jpg",
    "phoneImage": "/assets/landing/devices/speaking-zone-phone.jpg",
    "address": "ivygoo.com/community",
    "route": "/community",
    "alt": [
      "IvyGoo Speaking Zone with available conversation partners",
      "Suhbat uchun hamkorlar ko‘rsatilgan IvyGoo Speaking Zone",
      "Speaking Zone IvyGoo с доступными собеседниками"
    ],
    "laptopScreen": [
      "Speaking partners",
      "Suhbat hamkorlari",
      "Собеседники"
    ],
    "phoneScreen": [
      "Speaking on the go",
      "Istalgan joyda suhbat",
      "Общение в дороге"
    ],
    "steps": [
      {
        "title": [
          "Find a partner",
          "Hamkor toping",
          "Найдите партнёра"
        ],
        "body": [
          "See who is ready to talk, search by nickname and send a call invitation.",
          "Kim suhbatga tayyorligini ko‘ring, taxallus orqali qidiring va qo‘ng‘iroqqa taklif qiling.",
          "Смотрите, кто готов общаться, ищите по нику и отправляйте приглашение на звонок."
        ]
      },
      {
        "title": [
          "Voice rooms",
          "Ovozli xonalar",
          "Голосовые комнаты"
        ],
        "body": [
          "Join a conversation or create a room around a topic you want to practise.",
          "Suhbatga qo‘shiling yoki mashq qilmoqchi bo‘lgan mavzungizda xona oching.",
          "Присоединяйтесь к беседе или создайте комнату на тему, которую хотите обсудить."
        ]
      },
      {
        "title": [
          "Listen, then speak",
          "Tinglang, so‘ng gapiring",
          "Слушайте, затем говорите"
        ],
        "body": [
          "Enter as a listener or take a speaking seat when you are ready.",
          "Tinglovchi sifatida kiring yoki tayyor bo‘lganda so‘zlovchi o‘rniga o‘ting.",
          "Войдите как слушатель или займите место выступающего, когда будете готовы."
        ]
      },
      {
        "title": [
          "Your microphone, your choice",
          "Mikrofoningiz — sizning nazoratingizda",
          "Ваш микрофон под вашим контролем"
        ],
        "body": [
          "Control your microphone, leave the call whenever you need and manage unwanted callers.",
          "Mikrofonni boshqaring, kerak bo‘lganda suhbatdan chiqing va keraksiz qo‘ng‘iroqlarni boshqaring.",
          "Управляйте микрофоном, выходите из разговора в любой момент и ограничивайте нежелательные звонки."
        ]
      }
    ]
  }
]
