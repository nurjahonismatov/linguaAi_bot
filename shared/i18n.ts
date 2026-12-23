export type UILang = 'en' | 'uz' | 'ru';

export const BOT_LOCALES: Record<UILang, Record<string, string>> = {
  en: {
    welcome:
      'Welcome to <b>POLYGLOT</b> — your multilingual translation assistant.\n\n' +
      'Choose your target language once. Every text, voice message, photo, or document you send will be automatically detected and translated into that language.\n\n' +
      'Current target language: {flag} <b>{lang}</b>',
    menu_text: '🌐 Translate Text',
    menu_voice: '🎙️ Voice Translation',
    menu_image: '📸 Image Translation',
    menu_doc: '📄 Document Translation',
    menu_lang: '🌍 Select Language',
    menu_history: '📚 Translation History',
    menu_fav: '⭐ Favorites',
    menu_settings: '⚙️ Settings',
    menu_help: '❓ Help',
    prompt_text: 'Send any text message in any language. I will automatically detect the source language and translate it to {flag} <b>{lang}</b>.',
    prompt_voice: 'Send a voice message or audio file. I will detect the spoken language, transcribe it, and translate it to {flag} <b>{lang}</b>.',
    prompt_image: 'Send a photo or screenshot containing text. I will extract the text via OCR and translate it to {flag} <b>{lang}</b>.',
    prompt_doc: 'Send a <b>PDF</b>, <b>DOCX</b>, or <b>TXT</b> document (up to 15 MB). I will translate it and send the translated file back.',
    select_lang: '🌍 Select your target language (page {page}/{total}):\nCurrent: {flag} <b>{lang}</b>',
    search_lang_prompt: 'Send a language name or code to search (e.g. "Uzbek", "tr", "日本語"). Send /cancel to go back.',
    search_lang_empty: 'No supported language matched "{query}". Try another name or code.',
    lang_updated: 'Target language updated to {flag} <b>{lang}</b>. All new messages will be translated automatically.',
    btn_search: '🔎 Search',
    btn_prev: '◀️ Prev',
    btn_next: 'Next ▶️',
    btn_copy: '📋 Copy Text',
    btn_listen: '🔊 Listen',
    btn_change_lang: '🌐 Change Language',
    btn_save: '⭐ Save',
    btn_saved: '✅ Saved',
    btn_again: '🔄 Translate Again',
    btn_delete: '🗑 Delete',
    btn_clear_history: '🗑 Clear All History',
    detected_text_header: 'Original language: {src_flag} {src_lang}\nTarget language: {tgt_flag} {tgt_lang}',
    detected_voice_header: '🎙️ Detected language: {src_lang} {src_flag}',
    uncertain_note: '\n<i>Note: Language detection confidence is moderate ({conf}%). If this seems incorrect, please send a clearer sample.</i>',
    recognized_speech: '📝 Recognized speech:',
    translation_label: '🌍 {tgt_lang} translation:',
    extracted_text: '📄 Extracted text:',
    processing_voice: 'Processing voice message...',
    processing_image: 'Reading text from image...',
    processing_doc: 'Translating document...',
    voice_failed: 'I could not clearly recognize speech from that recording. Please try again in a quieter environment.',
    image_no_text: 'No readable text was detected in this image. Please send a clearer photo or screenshot.',
    doc_invalid: 'Unsupported file format. Please send a PDF, DOCX, or TXT file up to 15 MB.',
    doc_done: '✅ Document translated from {src_flag} {src_lang} to {tgt_flag} {tgt_lang}.',
    history_empty: 'Your translation history is empty. Send any text, voice message, photo, or document to start.',
    history_title: '📚 Recent Translation History ({count}):',
    history_cleared: 'All translation history has been cleared.',
    fav_empty: 'No saved favorites yet. Tap Save on any translation to bookmark it.',
    fav_title: '⭐ Saved Favorites ({count}):',
    settings_title: '⚙️ Settings\n\nTarget language: {flag} <b>{lang}</b>\nInterface language: <b>{ui}</b>\nAuto voice reply (TTS): <b>{tts}</b>',
    ui_lang_updated: 'Interface language updated to English.',
    blocked_msg: 'Your account has been restricted by the administrator.',
    rate_limit: 'Please wait a moment before sending another request.',
    help_text:
      '<b>POLYGLOT Help</b>\n\n' +
      '• Send any text message for instant auto-detected translation.\n' +
      '• Send any voice note or audio file for speech-to-text + translation.\n' +
      '• Send a photo or screenshot for OCR text extraction + translation.\n' +
      '• Send a PDF, DOCX, or TXT file to receive a translated document.\n\n' +
      '<b>Commands</b>\n' +
      '/start — Main menu\n' +
      '/lang — Choose target language\n' +
      '/history — View translation history\n' +
      '/favorites — View saved favorites\n' +
      '/settings — Configure preferences\n' +
      '/help — Show this guide',
    error_generic: 'Sorry, translation failed right now. Please try again in a few seconds.',
    tts_generating: 'Generating audio...',
    tts_failed: 'Audio playback is unavailable for this text right now.',
    copy_hint: 'Tap and hold the message above to copy, or copy below:\n<code>{text}</code>',
  },
  uz: {
    welcome:
      '<b>POLYGLOT</b> — ko‘p tilli tarjima yordamchisiga xush kelibsiz!\n\n' +
      'Maqsadli tilni bir marta tanlang. Shundan so‘ng yuborgan har bir matn, ovozli xabar, rasm yoki hujjat avtomatik aniqlanib, shu tilga tarjima qilinadi.\n\n' +
      'Joriy maqsadli til: {flag} <b>{lang}</b>',
    menu_text: '🌐 Matn tarjimasi',
    menu_voice: '🎙️ Ovozli tarjima',
    menu_image: '📸 Rasm tarjimasi',
    menu_doc: '📄 Hujjat tarjimasi',
    menu_lang: '🌍 Tilni tanlash',
    menu_history: '📚 Tarjima tarixi',
    menu_fav: '⭐ Saqlanganlar',
    menu_settings: '⚙️ Sozlamalar',
    menu_help: '❓ Yordam',
    prompt_text: 'Istalgan tildagi matn yuboring. Til avtomatik aniqlanib, {flag} <b>{lang}</b> tiliga tarjima qilinadi.',
    prompt_voice: 'Ovozli xabar yoki audio fayl yuboring. Nutq tili avtomatik aniqlanadi, matnga o‘giriladi va {flag} <b>{lang}</b> tiliga tarjima qilinadi.',
    prompt_image: 'Matnli rasm yoki skrinshot yuboring. Matn OCR orqali ajratib olinadi va {flag} <b>{lang}</b> tiliga tarjima qilinadi.',
    prompt_doc: '<b>PDF</b>, <b>DOCX</b> yoki <b>TXT</b> hujjat yuboring (15 MB gacha). Tarjima qilingan fayl qaytariladi.',
    select_lang: '🌍 Maqsadli tilni tanlang (sahifa {page}/{total}):\nJoriy: {flag} <b>{lang}</b>',
    search_lang_prompt: 'Til nomi yoki kodini yuboring (masalan: "English", "uz", "ru"). Bekor qilish uchun /cancel yuboring.',
    search_lang_empty: '"{query}" bo‘yicha til topilmadi. Boshqa nom yoki kod yuboring.',
    lang_updated: 'Maqsadli til {flag} <b>{lang}</b> ga o‘zgartirildi. Endi barcha xabarlar avtomatik shu tilga tarjima qilinadi.',
    btn_search: '🔎 Qidirish',
    btn_prev: '◀️ Oldingi',
    btn_next: 'Keyingi ▶️',
    btn_copy: '📋 Nusxalash',
    btn_listen: '🔊 Tinglash',
    btn_change_lang: '🌐 Tilni o‘zgartirish',
    btn_save: '⭐ Saqlash',
    btn_saved: '✅ Saqlandi',
    btn_again: '🔄 Qayta tarjima',
    btn_delete: '🗑 O‘chirish',
    btn_clear_history: '🗑 Tarixni tozalash',
    detected_text_header: 'Asl til: {src_flag} {src_lang}\nMaqsadli til: {tgt_flag} {tgt_lang}',
    detected_voice_header: '🎙️ Aniqlangan til: {src_lang} {src_flag}',
    uncertain_note: '\n<i>Eslatma: Tilni aniqlash ishonchliligi o‘rtacha ({conf}%). Noto‘g‘ri bo‘lsa, aniqroq ovoz yuboring.</i>',
    recognized_speech: '📝 Aniqlangan nutq:',
    translation_label: '🌍 {tgt_lang} tarjimasi:',
    extracted_text: '📄 Ajratilgan matn:',
    processing_voice: 'Ovozli xabar qayta ishlanmoqda...',
    processing_image: 'Rasmdan matn o‘qilmoqda...',
    processing_doc: 'Hujjat tarjima qilinmoqda...',
    voice_failed: 'Nutqni aniq tanib bo‘lmadi. Iltimos, tinchroq muhitda qayta yuboring.',
    image_no_text: 'Rasmda o‘qiladigan matn topilmadi. Aniqroq rasm yuboring.',
    doc_invalid: 'Qo‘llab-quvvatlanmaydigan format. 15 MB gacha bo‘lgan PDF, DOCX yoki TXT fayl yuboring.',
    doc_done: '✅ Hujjat {src_flag} {src_lang} tilidan {tgt_flag} {tgt_lang} tiliga tarjima qilindi.',
    history_empty: 'Tarjima tarixi bo‘sh. Boshlash uchun matn, ovoz, rasm yoki hujjat yuboring.',
    history_title: '📚 Oxirgi tarjimalar ({count}):',
    history_cleared: 'Barcha tarjima tarixi tozalandi.',
    fav_empty: 'Saqlangan tarjimalar yo‘q. Istalgan tarjimada Saqlash tugmasini bosing.',
    fav_title: '⭐ Saqlangan tarjimalar ({count}):',
    settings_title: '⚙️ Sozlamalar\n\nMaqsadli til: {flag} <b>{lang}</b>\nInterfeys tili: <b>{ui}</b>\nAvto ovozli javob (TTS): <b>{tts}</b>',
    ui_lang_updated: 'Interfeys tili O‘zbek tiliga o‘zgartirildi.',
    blocked_msg: 'Sizning hisobingiz administrator tomonidan cheklangan.',
    rate_limit: 'Iltimos, keyingi so‘rovdan oldin biroz kuting.',
    help_text:
      '<b>POLYGLOT Yordam</b>\n\n' +
      '• Matn yuboring — til avtomatik aniqlanadi va tarjima qilinadi.\n' +
      '• Ovozli xabar yuboring — nutq matnga o‘girilib tarjima qilinadi.\n' +
      '• Rasm yuboring — matn OCR orqali o‘qilib tarjima qilinadi.\n' +
      '• PDF, DOCX yoki TXT fayl yuboring — tarjima qilingan fayl qaytariladi.\n\n' +
      '<b>Buyruqlar</b>\n' +
      '/start — Asosiy menyu\n' +
      '/lang — Maqsadli tilni tanlash\n' +
      '/history — Tarjima tarixi\n' +
      '/favorites — Saqlanganlar\n' +
      '/settings — Sozlamalar\n' +
      '/help — Yordam',
    error_generic: 'Tarjima vaqtincha amalga oshmadi. Birozdan so‘ng qayta urinib ko‘ring.',
    tts_generating: 'Audio yaratilmoqda...',
    tts_failed: 'Ushbu matn uchun audio hozircha mavjud emas.',
    copy_hint: 'Nusxalash uchun matn ustiga bosing:\n<code>{text}</code>',
  },
  ru: {
    welcome:
      'Добро пожаловать в <b>POLYGLOT</b> — ваш многоязычный помощник по переводу.\n\n' +
      'Выберите целевой язык один раз. Каждый текст, голосовое сообщение, изображение или документ будут автоматически определены и переведены.\n\n' +
      'Текущий целевой язык: {flag} <b>{lang}</b>',
    menu_text: '🌐 Перевод текста',
    menu_voice: '🎙️ Голосовой перевод',
    menu_image: '📸 Перевод изображений',
    menu_doc: '📄 Перевод документов',
    menu_lang: '🌍 Выбрать язык',
    menu_history: '📚 История переводов',
    menu_fav: '⭐ Избранное',
    menu_settings: '⚙️ Настройки',
    menu_help: '❓ Помощь',
    prompt_text: 'Отправьте текст на любом языке. Я автоматически определю язык и переведу на {flag} <b>{lang}</b>.',
    prompt_voice: 'Отправьте голосовое сообщение или аудиофайл. Я распознаю речь, определю язык и переведу на {flag} <b>{lang}</b>.',
    prompt_image: 'Отправьте фото или скриншот с текстом. Я выполню OCR и переведу на {flag} <b>{lang}</b>.',
    prompt_doc: 'Отправьте документ <b>PDF</b>, <b>DOCX</b> или <b>TXT</b> (до 15 МБ). Я пришлю переведённый файл обратно.',
    select_lang: '🌍 Выберите целевой язык (стр. {page}/{total}):\nТекущий: {flag} <b>{lang}</b>',
    search_lang_prompt: 'Введите название языка или код (например: "English", "uz", "ru"). Для отмены отправьте /cancel.',
    search_lang_empty: 'Язык по запросу "{query}" не найден. Попробуйте другое название или код.',
    lang_updated: 'Целевой язык изменён на {flag} <b>{lang}</b>. Все новые сообщения будут переводиться автоматически.',
    btn_search: '🔎 Поиск',
    btn_prev: '◀️ Назад',
    btn_next: 'Далее ▶️',
    btn_copy: '📋 Копировать',
    btn_listen: '🔊 Слушать',
    btn_change_lang: '🌐 Сменить язык',
    btn_save: '⭐ Сохранить',
    btn_saved: '✅ Сохранено',
    btn_again: '🔄 Перевести снова',
    btn_delete: '🗑 Удалить',
    btn_clear_history: '🗑 Очистить историю',
    detected_text_header: 'Исходный язык: {src_flag} {src_lang}\nЦелевой язык: {tgt_flag} {tgt_lang}',
    detected_voice_header: '🎙️ Определённый язык: {src_lang} {src_flag}',
    uncertain_note: '\n<i>Примечание: уверенность определения языка средняя ({conf}%). При ошибке отправьте более чёткую запись.</i>',
    recognized_speech: '📝 Распознанная речь:',
    translation_label: '🌍 Перевод ({tgt_lang}):',
    extracted_text: '📄 Извлечённый текст:',
    processing_voice: 'Обрабатываю голосовое сообщение...',
    processing_image: 'Считываю текст с изображения...',
    processing_doc: 'Перевожу документ...',
    voice_failed: 'Не удалось чётко распознать речь. Пожалуйста, запишите сообщение в тихом месте.',
    image_no_text: 'На изображении не найден читаемый текст. Отправьте более чёткое фото.',
    doc_invalid: 'Неподдерживаемый формат. Отправьте PDF, DOCX или TXT файл до 15 МБ.',
    doc_done: '✅ Документ переведён с {src_flag} {src_lang} на {tgt_flag} {tgt_lang}.',
    history_empty: 'История переводов пуста. Отправьте текст, голос, фото или документ.',
    history_title: '📚 Недавние переводы ({count}):',
    history_cleared: 'Вся история переводов очищена.',
    fav_empty: 'Избранное пусто. Нажмите «Сохранить» под любым переводом.',
    fav_title: '⭐ Избранное ({count}):',
    settings_title: '⚙️ Настройки\n\nЦелевой язык: {flag} <b>{lang}</b>\nЯзык интерфейса: <b>{ui}</b>\nАвто озвучка (TTS): <b>{tts}</b>',
    ui_lang_updated: 'Язык интерфейса изменён на русский.',
    blocked_msg: 'Ваш аккаунт ограничен администратором.',
    rate_limit: 'Пожалуйста, подождите немного перед следующим запросом.',
    help_text:
      '<b>Помощь POLYGLOT</b>\n\n' +
      '• Отправьте любой текст для автоматического перевода.\n' +
      '• Отправьте голосовое сообщение для распознавания и перевода.\n' +
      '• Отправьте фото для OCR и перевода.\n' +
      '• Отправьте PDF, DOCX или TXT для перевода документа.\n\n' +
      '<b>Команды</b>\n' +
      '/start — Главное меню\n' +
      '/lang — Выбрать целевой язык\n' +
      '/history — История переводов\n' +
      '/favorites — Избранное\n' +
      '/settings — Настройки\n' +
      '/help — Справка',
    error_generic: 'Не удалось выполнить перевод. Попробуйте снова через несколько секунд.',
    tts_generating: 'Создаю аудио...',
    tts_failed: 'Озвучивание временно недоступно для этого текста.',
    copy_hint: 'Нажмите, чтобы скопировать:\n<code>{text}</code>',
  },
};

export function t(lang: UILang, key: string, vars: Record<string, string | number> = {}): string {
  const dict = BOT_LOCALES[lang] || BOT_LOCALES.en;
  let str = dict[key] ?? BOT_LOCALES.en[key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}
