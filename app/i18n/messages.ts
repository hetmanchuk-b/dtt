import type { Locale } from '../preferences/state'
export type { Locale } from '../preferences/state'

const ru = {
  LOGIN_TITLE: 'Вход в приложение',
  USERNAME: 'Имя пользователя',
  PASSWORD: 'Пароль',
  SHOW_PASSWORD: 'Показать пароль',
  HIDE_PASSWORD: 'Скрыть пароль',
  SIGN_IN: 'Войти',
  SIGNING_IN: 'Вход…',
  SIGN_OUT: 'Выйти',
  SIGNING_OUT: 'Выход…',
  REQUIRED_FIELD: 'Заполните это поле.',
  DEMO_ACCOUNT: 'Демонстрационный аккаунт',
  ORDERS_TITLE: 'Приходы',
  ADD_ORDER: 'Добавить приход',
  ADD_PRODUCT: 'Добавить продукт',
  CREATE_PRODUCT: 'Создать продукт',
  PRODUCT_FORM_FIELDS: 'Данные нового продукта',
  PRODUCT_FORM_REQUIRED:
    'Все поля обязательны. Продукт будет добавлен в указанный приход.',
  SERIAL_NUMBER_LABEL: 'Серийный номер',
  CONDITION_LABEL: 'Состояние',
  PRODUCT_WARRANTY_START: 'Начало гарантии',
  PRODUCT_WARRANTY_END: 'Окончание гарантии',
  PRICE_USD_LABEL: 'Цена USD',
  PRICE_UAH_LABEL: 'Цена UAH',
  SELECT_PRODUCT_TYPE: 'Выберите тип',
  PRODUCT_SERIAL_HINT: 'Целое число от 0 до 2147483647.',
  PRODUCT_PRICE_HINT:
    'Независимая цена: от 0 до 92233720368547758.07; точка и не более двух знаков после неё.',
  INVALID_PRODUCT_SERIAL: 'Введите целый серийный номер от 0 до 2147483647.',
  INVALID_PRODUCT_PRICE:
    'Введите неотрицательную цену до 92233720368547758.07, используя точку и до двух знаков после неё.',
  INVALID_PRODUCT_WARRANTY:
    'Выберите существующие дни с 0001 по 9999 год; окончание не раньше начала гарантии.',
  INVALID_PRODUCT_INPUT: 'Проверьте обязательные поля продукта, даты и цены.',
  CREATING_PRODUCT:
    'Создание… Дождитесь результата; закрытие временно недоступно.',
  PRODUCT_CREATED: 'Продукт создан в выбранном приходе.',
  PRODUCT_CREATE_UNCERTAIN:
    'Результат создания неизвестен: сервер мог добавить продукт или ещё выполнять запрос. Загрузите текущие данные, не повторяйте создание автоматически.',
  PRODUCT_CREATE_CHECKING:
    'Загрузка текущих данных… Результат создания остаётся неизвестным.',
  PRODUCT_CREATE_CHECKED_UNKNOWN:
    'Текущие данные загружены, но прежний запрос ещё может завершиться. Они не доказывают результат создания. Для новой попытки закройте и снова откройте форму.',
  PRODUCT_CREATE_CHECK_FAILED:
    'Не удалось загрузить данные. Результат создания неизвестен; повторите загрузку, не создание.',
  PRODUCT_CREATE_REFRESH_FAILED:
    'Продукт создан, но обновить список не удалось. Подтверждённый результат сохранён; повторите загрузку, не создание.',
  PRODUCT_CREATE_DETAIL_REFRESH_FAILED:
    'Продукт создан, но обновить состав прихода не удалось. Показан подтверждённый состав; повторите загрузку.',
  CREATE_ORDER: 'Создать приход',
  ORDER_FORM_FIELDS: 'Данные нового прихода',
  ORDER_TITLE_FIELD: 'Название (обязательно)',
  ORDER_DESCRIPTION_FIELD: 'Описание (необязательно)',
  ORDER_DATE_FIELD: 'Дата (обязательно)',
  INVALID_ORDER_INPUT:
    'Укажите название до 255 символов, описание до 2000 символов и корректную дату.',
  INVALID_ORDER_DATE:
    'Выберите существующий календарный день с 0001 по 9999 год.',
  CREATING_ORDER:
    'Создание… Дождитесь результата; закрытие временно недоступно.',
  ORDER_CREATED: 'Приход создан.',
  ORDER_CREATE_UNCERTAIN:
    'Результат создания неизвестен: сервер мог создать приход или ещё выполнять запрос. Не повторяйте создание автоматически; загрузите текущий список.',
  ORDER_CREATE_CHECKING:
    'Загрузка текущего списка… Результат создания остаётся неизвестным.',
  ORDER_CREATE_CHECKED_UNKNOWN:
    'Текущий список загружен. Прежний запрос ещё может завершиться; список не доказывает его результат. Для новой попытки закройте и снова откройте форму.',
  ORDER_CREATE_CHECK_FAILED:
    'Не удалось загрузить список. Результат создания неизвестен; повторите загрузку, не создание.',
  ORDER_CREATE_REFRESH_FAILED:
    'Приход создан, но обновить список не удалось. Подтверждённый приход сохранён; повторите загрузку, не создание.',
  SESSION_CONFIRMED: 'Сессия подтверждена сервером.',
  ORDERS_NEXT:
    'Список приходов и общий интерфейс будут добавлены на следующем шаге.',
  RETRY: 'Повторить проверку',
  CHECKING_SESSION: 'Проверка сессии…',
  INVALID_CREDENTIALS: 'Неверное имя пользователя или пароль.',
  LOGIN_RATE_LIMITED: 'Слишком много попыток входа. Повторите через минуту.',
  LOGIN_SESSION_CHANGED: 'Сессия изменилась в другой вкладке. Повторите вход.',
  COORDINATION_UNAVAILABLE:
    'Для безопасного входа нужен браузер с Web Locks и HTTPS (или localhost). Проверьте настройки браузера.',
  SERVICE_UNAVAILABLE:
    'Не удалось проверить сессию. Проверьте подключение и повторите попытку.',
  ORIGIN_FORBIDDEN:
    'Запрос отклонён. Откройте приложение по настроенному адресу.',
  INVALID_BODY: 'Проверьте введённые данные.',
  SESSION_EXPIRED: 'Сессия истекла. Войдите снова.',
  SIGNED_OUT: 'Вы вышли из приложения.',
  PRODUCTS_TITLE: 'Продукты',
  OVERVIEW_TITLE: 'Обзор',
  PRODUCT_TYPES_TITLE: 'Продукты по типам',
  CHART_LOADING: 'Загрузка диаграммы…',
  CHART_UNAVAILABLE:
    'Не удалось показать диаграмму. Данные доступны в таблице выше.',
  CHART_RETRY: 'Повторить загрузку диаграммы',
  DEMO_DATA_TITLE: 'Демонстрационные данные',
  RESTORE_DEMO_DATA: 'Восстановить демоданные',
  RESET_CONFIRM_TITLE: 'Восстановить демонстрационные данные?',
  RESET_SHARED_WARNING:
    'Общая база приходов и продуктов будет заменена исходными демоданными для всех вкладок и всех пользователей приложения. Текущие изменения будут потеряны. Сессии и настройки сохранятся.',
  RESET_PENDING:
    'Восстановление… Дождитесь результата; закрытие временно недоступно.',
  RESET_FAILED:
    'Запрос отклонён, восстановление не подтверждено. Закройте окно и подтвердите заново, если хотите повторить.',
  RESET_UNCERTAIN:
    'Результат восстановления неизвестен: сервер мог выполнить запрос или ещё выполнять его. Показанные данные могут быть устаревшими. Сначала загрузите текущие данные; снимок базы не доказывает завершение этого запроса.',
  RESET_UNKNOWN_REFRESH_FAILED:
    'Текущие данные загрузить не удалось. Результат восстановления остаётся неизвестным; повторите загрузку, не восстановление.',
  RESET_CHECKING:
    'Загрузка текущих данных… Результат запроса восстановления остаётся неизвестным.',
  RESET_CHECKED_UNKNOWN:
    'Текущие данные загружены, но результат прежнего запроса восстановления неизвестен: он всё ещё может завершиться позже. Для нового восстановления потребуется отдельное подтверждение.',
  RESET_READ_CURRENT: 'Загрузить текущие данные',
  RESET_REFRESHING: 'Демоданные восстановлены. Загрузка обновлённого списка…',
  RESET_REFRESH_FAILED:
    'Демоданные восстановлены, но обновлённый список загрузить не удалось. Повторите загрузку данных, не восстановление.',
  RESET_SUCCEEDED: 'Демоданные восстановлены, список обновлён.',
  WAREHOUSE_TITLE: 'Демонстрационный склад',
  WAREHOUSE_TEST_DATA:
    'Тестовые данные: вымышленный склад в общественном месте, не реальный объект.',
  MAP_KEYBOARD_HINT:
    'Карта: Tab для перехода, стрелки для перемещения, +/− для масштаба. Tab выводит с карты. Колесо прокручивает страницу.',
  MAP_LOADING: 'Загрузка карты…',
  MAP_UNAVAILABLE: 'Карта недоступна. Местоположение указано выше.',
  MAP_RETRY: 'Повторить загрузку карты',
  MAP_ZOOM_IN: 'Приблизить',
  MAP_ZOOM_OUT: 'Отдалить',
  LANGUAGE: 'Язык',
  NAVIGATION: 'Навигация',
  MAIN_NAVIGATION: 'Основная навигация',
  SKIP_CONTENT: 'К содержимому',
  NO_JAVASCRIPT: 'Для работы приложения необходимо включить JavaScript.',
  LOADING_INVENTORY: 'Загрузка данных…',
  UPDATING_INVENTORY: 'Обновление данных…',
  NAVIGATING_INVENTORY: 'Загрузка следующей страницы…',
  INVENTORY_REFRESH_FAILED:
    'Не удалось обновить данные. Показанные данные сохранены и могут быть устаревшими.',
  INVENTORY_UNAVAILABLE: 'Не удалось загрузить данные. Попробуйте ещё раз.',
  RETRY_INVENTORY: 'Повторить загрузку',
  EMPTY_ORDERS: 'Приходов пока нет.',
  OPEN_ORDER_DETAILS: 'Открыть состав прихода',
  CLOSE_ORDER_DETAILS: 'Закрыть состав прихода',
  ORDER_DETAILS_UNAVAILABLE: 'Не удалось загрузить состав прихода.',
  EMPTY_ORDER_PRODUCTS: 'В этом приходе нет продуктов.',
  ORDER_REMOVED: 'Приход больше недоступен.',
  DELETE_ORDER: 'Удалить приход',
  CONFIRM_ORDER_DELETE: 'Удалить этот приход?',
  CANCEL_DELETE: 'Отменить',
  DELETE_WARNING_START: 'Также будут удалены продукты: ',
  DELETE_WARNING_END: '. Это действие нельзя отменить.',
  DELETE_REVALIDATE: 'Перед удалением необходимо проверить состав прихода.',
  DELETING_ORDER:
    'Удаление… Дождитесь результата; закрытие временно недоступно.',
  DELETE_FAILED:
    'Не удалось удалить приход. Повторно загрузите его перед новой попыткой.',
  DELETE_UNCERTAIN:
    'Результат удаления неизвестен: сервер мог выполнить запрос. Проверьте данные перед новой попыткой.',
  CHECK_DELETE_RESULT: 'Проверить результат',
  ORDER_DELETED: 'Приход и его продукты удалены.',
  DELETE_RECONCILE_FAILED:
    'Не удалось обновить список. Подтверждённые удаления сохранены; остальные данные могут быть устаревшими.',
  CREATED_LABEL: 'Дата создания',
  TOTALS_LABEL: 'Суммы',
  EMPTY_PRODUCTS: 'Продуктов пока нет.',
  ALL_PRODUCT_TYPES: 'Все типы',
  NO_MATCHING_PRODUCTS: 'Продуктов выбранного типа нет.',
  PRODUCT_TITLE_LABEL: 'Название продукта',
  WARRANTY_START_LABEL: 'С',
  WARRANTY_END_LABEL: 'По',
  PRICES_LABEL: 'Цены',
  SHOWN_PRODUCTS_LABEL: 'Показано',
  TOTAL_PRODUCTS_LABEL: 'Всего',
  PRODUCTS_TABLE_LABEL: 'Список продуктов',
  ACTIONS_LABEL: 'Действия',
  DELETE_PRODUCT: 'Удалить продукт',
  CONFIRM_PRODUCT_DELETE: 'Удалить этот продукт?',
  PRODUCT_DELETE_WARNING:
    'Будет удалён только этот продукт. Приход сохранится, даже если станет пустым. Это действие нельзя отменить.',
  DELETING_PRODUCT:
    'Удаление… Дождитесь результата; закрытие временно недоступно.',
  PRODUCT_UNAVAILABLE:
    'Не удалось проверить продукт. Повторите загрузку перед удалением.',
  PRODUCT_DELETE_FAILED:
    'Удаление отклонено. Проверьте продукт перед новой попыткой.',
  PRODUCT_DELETE_UNCERTAIN:
    'Результат удаления неизвестен: сервер мог выполнить запрос или ещё выполнять его. Проверьте текущие данные, не повторяйте удаление автоматически.',
  PRODUCT_DELETE_STILL_UNKNOWN:
    'Продукт пока существует, но прежний запрос ещё может завершиться. Закройте окно; для новой попытки потребуется отдельное подтверждение.',
  PRODUCT_DELETED: 'Продукт удалён. Приход сохранён.',
  PRODUCT_REMOVED: 'Продукт больше недоступен. Список обновляется.',
  PRODUCT_DELETE_REFRESH_FAILED:
    'Удаление подтверждено, но обновить данные не удалось. Показанный список может быть устаревшим; повторите загрузку, не удаление.',
  INVALID_PRODUCT_ID: 'Указан неверный номер продукта.',
  PRODUCT_NOT_FOUND: 'Продукт не найден. Обновите список.',
  PRODUCT_NEW: 'Новый',
  PRODUCT_USED: 'Б/У',
  PRODUCT_COUNT_LABEL: 'Продуктов',
  TYPE_LABEL: 'Тип',
  ORDER_LABEL: 'Приход',
  WARRANTY_LABEL: 'Гарантия',
  INVENTORY_COUNT_LABEL: 'Количество продуктов',
  TAB_COUNT_LABEL: 'Активные вкладки',
  TAB_COUNT_PENDING: 'Подключение…',
  TAB_COUNT_UNAVAILABLE: 'Нет связи',
  CLOCK_LABEL: 'Текущее время',
  CLOCK_PENDING: 'Определение времени…',
  INVALID_ORDER_ID: 'Указан неверный номер прихода.',
  INVALID_QUERY: 'Параметры запроса указаны неверно.',
  INVALID_PRODUCT_TYPE: 'Выбран неверный тип продукта.',
  RESET_CONFIRMATION_REQUIRED: 'Подтвердите сброс данных.',
  UNAUTHENTICATED: 'Сессия истекла. Войдите снова.',
  ORDER_NOT_FOUND: 'Приход не найден. Обновите список.',
  BODY_TOO_LARGE: 'Слишком большой запрос.',
  JSON_REQUIRED: 'Не удалось обработать запрос. Проверьте данные.',
} as const

const en: Record<keyof typeof ru, string> = {
  LOGIN_TITLE: 'Sign in',
  USERNAME: 'Username',
  PASSWORD: 'Password',
  SHOW_PASSWORD: 'Show password',
  HIDE_PASSWORD: 'Hide password',
  SIGN_IN: 'Sign in',
  SIGNING_IN: 'Signing in…',
  SIGN_OUT: 'Sign out',
  SIGNING_OUT: 'Signing out…',
  REQUIRED_FIELD: 'This field is required.',
  DEMO_ACCOUNT: 'Demo account',
  ORDERS_TITLE: 'Orders',
  ADD_ORDER: 'Add order',
  ADD_PRODUCT: 'Add product',
  CREATE_PRODUCT: 'Create product',
  PRODUCT_FORM_FIELDS: 'New product details',
  PRODUCT_FORM_REQUIRED:
    'All fields are required. The product belongs to the order shown above.',
  SERIAL_NUMBER_LABEL: 'Serial number',
  CONDITION_LABEL: 'Condition',
  PRODUCT_WARRANTY_START: 'Warranty start',
  PRODUCT_WARRANTY_END: 'Warranty end',
  PRICE_USD_LABEL: 'USD price',
  PRICE_UAH_LABEL: 'UAH price',
  SELECT_PRODUCT_TYPE: 'Choose a type',
  PRODUCT_SERIAL_HINT: 'An integer from 0 to 2147483647.',
  PRODUCT_PRICE_HINT:
    'Independent price: 0 to 92233720368547758.07; use a dot and at most two decimal places.',
  INVALID_PRODUCT_SERIAL:
    'Enter an integer serial number from 0 to 2147483647.',
  INVALID_PRODUCT_PRICE:
    'Enter a nonnegative price up to 92233720368547758.07, using a dot and up to two decimal places.',
  INVALID_PRODUCT_WARRANTY:
    'Choose existing days from year 0001 to 9999; the warranty end must not precede its start.',
  INVALID_PRODUCT_INPUT: 'Check the required product fields, dates and prices.',
  CREATING_PRODUCT:
    'Creating… Wait for the result; closing is temporarily disabled.',
  PRODUCT_CREATED: 'Product created in the selected order.',
  PRODUCT_CREATE_UNCERTAIN:
    'The creation outcome is unknown: the server may have added the product or may still be processing it. Load current data; do not automatically repeat creation.',
  PRODUCT_CREATE_CHECKING:
    'Loading current data… The creation outcome remains unknown.',
  PRODUCT_CREATE_CHECKED_UNKNOWN:
    'Current data loaded, but the earlier request may still finish. This does not prove the creation outcome. Close and reopen the form for a new attempt.',
  PRODUCT_CREATE_CHECK_FAILED:
    'Could not load data. The creation outcome is unknown; retry loading, not creation.',
  PRODUCT_CREATE_REFRESH_FAILED:
    'Product created, but the list could not be refreshed. The confirmed result is retained; retry loading, not creation.',
  PRODUCT_CREATE_DETAIL_REFRESH_FAILED:
    'Product created, but order contents could not be refreshed. The confirmed contents are retained; retry loading.',
  CREATE_ORDER: 'Create order',
  ORDER_FORM_FIELDS: 'New order details',
  ORDER_TITLE_FIELD: 'Title (required)',
  ORDER_DESCRIPTION_FIELD: 'Description (optional)',
  ORDER_DATE_FIELD: 'Date (required)',
  INVALID_ORDER_INPUT:
    'Enter a title up to 255 characters, a description up to 2000 characters and a valid date.',
  INVALID_ORDER_DATE: 'Choose an existing calendar day from year 0001 to 9999.',
  CREATING_ORDER:
    'Creating… Wait for the result; closing is temporarily disabled.',
  ORDER_CREATED: 'Order created.',
  ORDER_CREATE_UNCERTAIN:
    'The creation outcome is unknown: the server may have created the order or may still be processing it. Do not automatically repeat creation; load the current list.',
  ORDER_CREATE_CHECKING:
    'Loading the current list… The creation outcome remains unknown.',
  ORDER_CREATE_CHECKED_UNKNOWN:
    'Current list loaded. The earlier request may still finish; the list does not prove its outcome. Close and reopen the form for a new attempt.',
  ORDER_CREATE_CHECK_FAILED:
    'Could not load the list. The creation outcome is unknown; retry loading, not creation.',
  ORDER_CREATE_REFRESH_FAILED:
    'Order created, but the list could not be refreshed. The confirmed order is retained; retry loading, not creation.',
  SESSION_CONFIRMED: 'Session confirmed by the server.',
  ORDERS_NEXT:
    'The order list and shared interface will be added in the next step.',
  RETRY: 'Retry session check',
  CHECKING_SESSION: 'Checking session…',
  INVALID_CREDENTIALS: 'Incorrect username or password.',
  LOGIN_RATE_LIMITED: 'Too many sign-in attempts. Try again in one minute.',
  LOGIN_SESSION_CHANGED:
    'The session changed in another tab. Try signing in again.',
  COORDINATION_UNAVAILABLE:
    'Secure sign-in requires a browser with Web Locks and HTTPS (or localhost). Check your browser settings.',
  SERVICE_UNAVAILABLE:
    'Could not verify the session. Check your connection and try again.',
  ORIGIN_FORBIDDEN: 'Request rejected. Open the app at its configured address.',
  INVALID_BODY: 'Check the information you entered.',
  SESSION_EXPIRED: 'Your session expired. Sign in again.',
  SIGNED_OUT: 'You have signed out.',
  PRODUCTS_TITLE: 'Products',
  OVERVIEW_TITLE: 'Overview',
  PRODUCT_TYPES_TITLE: 'Products by type',
  CHART_LOADING: 'Loading chart…',
  CHART_UNAVAILABLE:
    'Could not display the chart. Data is available in the table above.',
  CHART_RETRY: 'Retry chart',
  DEMO_DATA_TITLE: 'Demonstration data',
  RESTORE_DEMO_DATA: 'Restore demo data',
  RESET_CONFIRM_TITLE: 'Restore demonstration data?',
  RESET_SHARED_WARNING:
    'The shared orders and products database will be replaced with the original demo data for every tab and every user of this application. Current changes will be lost. Sessions and preferences will be preserved.',
  RESET_PENDING:
    'Restoring… Wait for the result; closing is temporarily disabled.',
  RESET_FAILED:
    'The request was rejected; restoration is not confirmed. Close this dialog and confirm again if you want to retry.',
  RESET_UNCERTAIN:
    'The restoration outcome is unknown: the server may have completed the request or may still be processing it. Displayed data may be outdated. Load current data first; a database snapshot cannot prove this request has finished.',
  RESET_UNKNOWN_REFRESH_FAILED:
    'Could not load current data. The restoration outcome remains unknown; retry loading, not restoration.',
  RESET_CHECKING:
    'Loading current data… The restoration request outcome remains unknown.',
  RESET_CHECKED_UNKNOWN:
    'Current data loaded, but the earlier restoration outcome is unknown: that request may still finish later. Restoring again requires a separate new confirmation.',
  RESET_READ_CURRENT: 'Load current data',
  RESET_REFRESHING: 'Demo data restored. Loading the updated list…',
  RESET_REFRESH_FAILED:
    'Demo data restored, but the updated list could not be loaded. Retry loading data, not restoration.',
  RESET_SUCCEEDED: 'Demo data restored and the list updated.',
  WAREHOUSE_TITLE: 'Demonstration warehouse',
  WAREHOUSE_TEST_DATA:
    'Test data: a fictional warehouse in a public place, not a real facility.',
  MAP_KEYBOARD_HINT:
    'Map: Tab to focus, arrow keys to pan, +/− to zoom. Tab leaves the map. The wheel scrolls the page.',
  MAP_LOADING: 'Loading map…',
  MAP_UNAVAILABLE: 'Map unavailable. The location is listed above.',
  MAP_RETRY: 'Retry map',
  MAP_ZOOM_IN: 'Zoom in',
  MAP_ZOOM_OUT: 'Zoom out',
  LANGUAGE: 'Language',
  NAVIGATION: 'Navigation',
  MAIN_NAVIGATION: 'Main navigation',
  SKIP_CONTENT: 'Skip to content',
  NO_JAVASCRIPT: 'JavaScript must be enabled to use this application.',
  LOADING_INVENTORY: 'Loading data…',
  UPDATING_INVENTORY: 'Updating data…',
  NAVIGATING_INVENTORY: 'Loading the next page…',
  INVENTORY_REFRESH_FAILED:
    'Could not update data. Displayed data has been retained and may be outdated.',
  INVENTORY_UNAVAILABLE: 'Could not load data. Please try again.',
  RETRY_INVENTORY: 'Retry loading',
  EMPTY_ORDERS: 'There are no orders yet.',
  OPEN_ORDER_DETAILS: 'Open order details',
  CLOSE_ORDER_DETAILS: 'Close order details',
  ORDER_DETAILS_UNAVAILABLE: 'Could not load order details.',
  EMPTY_ORDER_PRODUCTS: 'This order has no products.',
  ORDER_REMOVED: 'The order is no longer available.',
  DELETE_ORDER: 'Delete order',
  CONFIRM_ORDER_DELETE: 'Delete this order?',
  CANCEL_DELETE: 'Cancel',
  DELETE_WARNING_START: 'Products that will also be deleted: ',
  DELETE_WARNING_END: '. This action cannot be undone.',
  DELETE_REVALIDATE: 'The order contents must be checked before deletion.',
  DELETING_ORDER:
    'Deleting… Wait for the result; closing is temporarily disabled.',
  DELETE_FAILED: 'Could not delete the order. Reload it before trying again.',
  DELETE_UNCERTAIN:
    'The deletion outcome is unknown: the server may have completed it. Check the data before trying again.',
  CHECK_DELETE_RESULT: 'Check outcome',
  ORDER_DELETED: 'The order and its products were deleted.',
  DELETE_RECONCILE_FAILED:
    'Could not refresh the list. Confirmed deletions are retained; other data may be outdated.',
  CREATED_LABEL: 'Created',
  TOTALS_LABEL: 'Totals',
  EMPTY_PRODUCTS: 'There are no products yet.',
  ALL_PRODUCT_TYPES: 'All types',
  NO_MATCHING_PRODUCTS: 'There are no products of the selected type.',
  PRODUCT_TITLE_LABEL: 'Product title',
  WARRANTY_START_LABEL: 'From',
  WARRANTY_END_LABEL: 'To',
  PRICES_LABEL: 'Prices',
  SHOWN_PRODUCTS_LABEL: 'Shown',
  TOTAL_PRODUCTS_LABEL: 'Total',
  PRODUCTS_TABLE_LABEL: 'Product list',
  ACTIONS_LABEL: 'Actions',
  DELETE_PRODUCT: 'Delete product',
  CONFIRM_PRODUCT_DELETE: 'Delete this product?',
  PRODUCT_DELETE_WARNING:
    'Only this product will be deleted. Its order will remain, even if empty. This action cannot be undone.',
  DELETING_PRODUCT:
    'Deleting… Wait for the result; closing is temporarily disabled.',
  PRODUCT_UNAVAILABLE:
    'Could not verify the product. Reload it before deleting.',
  PRODUCT_DELETE_FAILED:
    'Deletion was rejected. Check the product before trying again.',
  PRODUCT_DELETE_UNCERTAIN:
    'The deletion outcome is unknown: the server may have completed it or may still be processing it. Check current data; do not automatically repeat deletion.',
  PRODUCT_DELETE_STILL_UNKNOWN:
    'The product currently exists, but the earlier request may still finish. Close this dialog; another attempt requires a separate confirmation.',
  PRODUCT_DELETED: 'Product deleted. Its order was retained.',
  PRODUCT_REMOVED: 'The product is no longer available. Refreshing data.',
  PRODUCT_DELETE_REFRESH_FAILED:
    'Removal is confirmed, but data could not be refreshed. Displayed data may be outdated; retry loading, not deletion.',
  INVALID_PRODUCT_ID: 'The product ID is invalid.',
  PRODUCT_NOT_FOUND: 'Product not found. Refresh the list.',
  PRODUCT_NEW: 'New',
  PRODUCT_USED: 'Used',
  PRODUCT_COUNT_LABEL: 'Products',
  TYPE_LABEL: 'Type',
  ORDER_LABEL: 'Order',
  WARRANTY_LABEL: 'Warranty',
  INVENTORY_COUNT_LABEL: 'Product count',
  TAB_COUNT_LABEL: 'Active tabs',
  TAB_COUNT_PENDING: 'Connecting…',
  TAB_COUNT_UNAVAILABLE: 'Disconnected',
  CLOCK_LABEL: 'Current time',
  CLOCK_PENDING: 'Detecting time…',
  INVALID_ORDER_ID: 'The order ID is invalid.',
  INVALID_QUERY: 'The query parameters are invalid.',
  INVALID_PRODUCT_TYPE: 'The selected product type is invalid.',
  RESET_CONFIRMATION_REQUIRED: 'Confirm the data reset.',
  UNAUTHENTICATED: 'Your session expired. Sign in again.',
  ORDER_NOT_FOUND: 'Order not found. Refresh the list.',
  BODY_TOO_LARGE: 'The request is too large.',
  JSON_REQUIRED: 'Could not process the request. Check the data.',
}

const uk: Record<keyof typeof ru, string> = {
  LOGIN_TITLE: 'Вхід у застосунок',
  USERNAME: 'Ім’я користувача',
  PASSWORD: 'Пароль',
  SHOW_PASSWORD: 'Показати пароль',
  HIDE_PASSWORD: 'Приховати пароль',
  SIGN_IN: 'Увійти',
  SIGNING_IN: 'Вхід…',
  SIGN_OUT: 'Вийти',
  SIGNING_OUT: 'Вихід…',
  REQUIRED_FIELD: 'Заповніть це поле.',
  DEMO_ACCOUNT: 'Демонстраційний обліковий запис',
  ORDERS_TITLE: 'Надходження',
  ADD_ORDER: 'Додати надходження',
  ADD_PRODUCT: 'Додати продукт',
  CREATE_PRODUCT: 'Створити продукт',
  PRODUCT_FORM_FIELDS: 'Дані нового продукту',
  PRODUCT_FORM_REQUIRED:
    'Усі поля обов’язкові. Продукт буде додано до вказаного надходження.',
  SERIAL_NUMBER_LABEL: 'Серійний номер',
  CONDITION_LABEL: 'Стан',
  PRODUCT_WARRANTY_START: 'Початок гарантії',
  PRODUCT_WARRANTY_END: 'Закінчення гарантії',
  PRICE_USD_LABEL: 'Ціна USD',
  PRICE_UAH_LABEL: 'Ціна UAH',
  SELECT_PRODUCT_TYPE: 'Виберіть тип',
  PRODUCT_SERIAL_HINT: 'Ціле число від 0 до 2147483647.',
  PRODUCT_PRICE_HINT:
    'Незалежна ціна: від 0 до 92233720368547758.07; крапка й не більше двох знаків після неї.',
  INVALID_PRODUCT_SERIAL: 'Уведіть цілий серійний номер від 0 до 2147483647.',
  INVALID_PRODUCT_PRICE:
    'Уведіть невід’ємну ціну до 92233720368547758.07, використовуючи крапку та до двох знаків після неї.',
  INVALID_PRODUCT_WARRANTY:
    'Виберіть наявні дні з 0001 до 9999 року; закінчення не раніше початку гарантії.',
  INVALID_PRODUCT_INPUT: 'Перевірте обов’язкові поля продукту, дати та ціни.',
  CREATING_PRODUCT:
    'Створення… Дочекайтеся результату; закриття тимчасово недоступне.',
  PRODUCT_CREATED: 'Продукт створено у вибраному надходженні.',
  PRODUCT_CREATE_UNCERTAIN:
    'Результат створення невідомий: сервер міг додати продукт або ще виконувати запит. Завантажте поточні дані, не повторюйте створення автоматично.',
  PRODUCT_CREATE_CHECKING:
    'Завантаження поточних даних… Результат створення залишається невідомим.',
  PRODUCT_CREATE_CHECKED_UNKNOWN:
    'Поточні дані завантажено, але попередній запит ще може завершитися. Вони не доводять результат створення. Для нової спроби закрийте та знову відкрийте форму.',
  PRODUCT_CREATE_CHECK_FAILED:
    'Не вдалося завантажити дані. Результат створення невідомий; повторіть завантаження, не створення.',
  PRODUCT_CREATE_REFRESH_FAILED:
    'Продукт створено, але оновити список не вдалося. Підтверджений результат збережено; повторіть завантаження, не створення.',
  PRODUCT_CREATE_DETAIL_REFRESH_FAILED:
    'Продукт створено, але оновити склад надходження не вдалося. Показано підтверджений склад; повторіть завантаження.',
  CREATE_ORDER: 'Створити надходження',
  ORDER_FORM_FIELDS: 'Дані нового надходження',
  ORDER_TITLE_FIELD: 'Назва (обов’язково)',
  ORDER_DESCRIPTION_FIELD: 'Опис (необов’язково)',
  ORDER_DATE_FIELD: 'Дата (обов’язково)',
  INVALID_ORDER_INPUT:
    'Укажіть назву до 255 символів, опис до 2000 символів і коректну дату.',
  INVALID_ORDER_DATE: 'Виберіть наявний календарний день з 0001 до 9999 року.',
  CREATING_ORDER:
    'Створення… Дочекайтеся результату; закриття тимчасово недоступне.',
  ORDER_CREATED: 'Надходження створено.',
  ORDER_CREATE_UNCERTAIN:
    'Результат створення невідомий: сервер міг створити надходження або ще виконувати запит. Не повторюйте створення автоматично; завантажте поточний список.',
  ORDER_CREATE_CHECKING:
    'Завантаження поточного списку… Результат створення залишається невідомим.',
  ORDER_CREATE_CHECKED_UNKNOWN:
    'Поточний список завантажено. Попередній запит ще може завершитися; список не доводить його результат. Для нової спроби закрийте та знову відкрийте форму.',
  ORDER_CREATE_CHECK_FAILED:
    'Не вдалося завантажити список. Результат створення невідомий; повторіть завантаження, не створення.',
  ORDER_CREATE_REFRESH_FAILED:
    'Надходження створено, але оновити список не вдалося. Підтверджене надходження збережено; повторіть завантаження, не створення.',
  SESSION_CONFIRMED: 'Сесію підтверджено сервером.',
  ORDERS_NEXT:
    'Список надходжень і спільний інтерфейс буде додано на наступному кроці.',
  RETRY: 'Повторити перевірку',
  CHECKING_SESSION: 'Перевірка сесії…',
  INVALID_CREDENTIALS: 'Неправильне ім’я користувача або пароль.',
  LOGIN_RATE_LIMITED: 'Забагато спроб входу. Спробуйте ще раз за хвилину.',
  LOGIN_SESSION_CHANGED:
    'Сесія змінилася в іншій вкладці. Спробуйте увійти ще раз.',
  COORDINATION_UNAVAILABLE:
    'Для безпечного входу потрібен браузер із Web Locks і HTTPS (або localhost). Перевірте налаштування браузера.',
  SERVICE_UNAVAILABLE:
    'Не вдалося перевірити сесію. Перевірте з’єднання та спробуйте ще раз.',
  ORIGIN_FORBIDDEN:
    'Запит відхилено. Відкрийте застосунок за налаштованою адресою.',
  INVALID_BODY: 'Перевірте введені дані.',
  SESSION_EXPIRED: 'Термін дії сесії завершився. Увійдіть знову.',
  SIGNED_OUT: 'Ви вийшли із застосунку.',
  PRODUCTS_TITLE: 'Продукти',
  OVERVIEW_TITLE: 'Огляд',
  PRODUCT_TYPES_TITLE: 'Продукти за типами',
  CHART_LOADING: 'Завантаження діаграми…',
  CHART_UNAVAILABLE:
    'Не вдалося показати діаграму. Дані доступні в таблиці вище.',
  CHART_RETRY: 'Повторити завантаження діаграми',
  DEMO_DATA_TITLE: 'Демонстраційні дані',
  RESTORE_DEMO_DATA: 'Відновити демодані',
  RESET_CONFIRM_TITLE: 'Відновити демонстраційні дані?',
  RESET_SHARED_WARNING:
    'Спільну базу надходжень і продуктів буде замінено початковими демоданими для всіх вкладок і всіх користувачів застосунку. Поточні зміни буде втрачено. Сесії та налаштування збережуться.',
  RESET_PENDING:
    'Відновлення… Дочекайтеся результату; закриття тимчасово недоступне.',
  RESET_FAILED:
    'Запит відхилено, відновлення не підтверджено. Закрийте вікно та підтвердьте заново, якщо хочете повторити.',
  RESET_UNCERTAIN:
    'Результат відновлення невідомий: сервер міг виконати запит або ще виконувати його. Показані дані можуть бути застарілими. Спочатку завантажте поточні дані; знімок бази не доводить завершення цього запиту.',
  RESET_UNKNOWN_REFRESH_FAILED:
    'Не вдалося завантажити поточні дані. Результат відновлення залишається невідомим; повторіть завантаження, не відновлення.',
  RESET_CHECKING:
    'Завантаження поточних даних… Результат запиту відновлення залишається невідомим.',
  RESET_CHECKED_UNKNOWN:
    'Поточні дані завантажено, але результат попереднього запиту відновлення невідомий: він ще може завершитися пізніше. Для нового відновлення потрібне окреме підтвердження.',
  RESET_READ_CURRENT: 'Завантажити поточні дані',
  RESET_REFRESHING: 'Демодані відновлено. Завантаження оновленого списку…',
  RESET_REFRESH_FAILED:
    'Демодані відновлено, але оновлений список завантажити не вдалося. Повторіть завантаження даних, не відновлення.',
  RESET_SUCCEEDED: 'Демодані відновлено, список оновлено.',
  WAREHOUSE_TITLE: 'Демонстраційний склад',
  WAREHOUSE_TEST_DATA:
    'Тестові дані: вигаданий склад у громадському місці, не реальний об’єкт.',
  MAP_KEYBOARD_HINT:
    'Карта: Tab для переходу, стрілки для переміщення, +/− для масштабу. Tab виводить із карти. Колесо прокручує сторінку.',
  MAP_LOADING: 'Завантаження карти…',
  MAP_UNAVAILABLE: 'Карта недоступна. Місцеположення вказано вище.',
  MAP_RETRY: 'Повторити завантаження карти',
  MAP_ZOOM_IN: 'Наблизити',
  MAP_ZOOM_OUT: 'Віддалити',
  LANGUAGE: 'Мова',
  NAVIGATION: 'Навігація',
  MAIN_NAVIGATION: 'Основна навігація',
  SKIP_CONTENT: 'Перейти до вмісту',
  NO_JAVASCRIPT: 'Для роботи застосунку потрібно ввімкнути JavaScript.',
  LOADING_INVENTORY: 'Завантаження даних…',
  UPDATING_INVENTORY: 'Оновлення даних…',
  NAVIGATING_INVENTORY: 'Завантаження наступної сторінки…',
  INVENTORY_REFRESH_FAILED:
    'Не вдалося оновити дані. Показані дані збережено й вони можуть бути застарілими.',
  INVENTORY_UNAVAILABLE: 'Не вдалося завантажити дані. Спробуйте ще раз.',
  RETRY_INVENTORY: 'Повторити завантаження',
  EMPTY_ORDERS: 'Надходжень поки немає.',
  OPEN_ORDER_DETAILS: 'Відкрити склад надходження',
  CLOSE_ORDER_DETAILS: 'Закрити склад надходження',
  ORDER_DETAILS_UNAVAILABLE: 'Не вдалося завантажити склад надходження.',
  EMPTY_ORDER_PRODUCTS: 'У цьому надходженні немає продуктів.',
  ORDER_REMOVED: 'Надходження більше недоступне.',
  DELETE_ORDER: 'Видалити надходження',
  CONFIRM_ORDER_DELETE: 'Видалити це надходження?',
  CANCEL_DELETE: 'Скасувати',
  DELETE_WARNING_START: 'Також будуть видалені продукти: ',
  DELETE_WARNING_END: '. Цю дію неможливо скасувати.',
  DELETE_REVALIDATE: 'Перед видаленням потрібно перевірити склад надходження.',
  DELETING_ORDER:
    'Видалення… Дочекайтеся результату; закриття тимчасово недоступне.',
  DELETE_FAILED:
    'Не вдалося видалити надходження. Завантажте його знову перед новою спробою.',
  DELETE_UNCERTAIN:
    'Результат видалення невідомий: сервер міг виконати запит. Перевірте дані перед новою спробою.',
  CHECK_DELETE_RESULT: 'Перевірити результат',
  ORDER_DELETED: 'Надходження та його продукти видалено.',
  DELETE_RECONCILE_FAILED:
    'Не вдалося оновити список. Підтверджені видалення збережено; інші дані можуть бути застарілими.',
  CREATED_LABEL: 'Дата створення',
  TOTALS_LABEL: 'Суми',
  EMPTY_PRODUCTS: 'Продуктів поки немає.',
  ALL_PRODUCT_TYPES: 'Усі типи',
  NO_MATCHING_PRODUCTS: 'Продуктів вибраного типу немає.',
  PRODUCT_TITLE_LABEL: 'Назва продукту',
  WARRANTY_START_LABEL: 'З',
  WARRANTY_END_LABEL: 'До',
  PRICES_LABEL: 'Ціни',
  SHOWN_PRODUCTS_LABEL: 'Показано',
  TOTAL_PRODUCTS_LABEL: 'Усього',
  PRODUCTS_TABLE_LABEL: 'Список продуктів',
  ACTIONS_LABEL: 'Дії',
  DELETE_PRODUCT: 'Видалити продукт',
  CONFIRM_PRODUCT_DELETE: 'Видалити цей продукт?',
  PRODUCT_DELETE_WARNING:
    'Буде видалено лише цей продукт. Надходження залишиться, навіть якщо стане порожнім. Цю дію неможливо скасувати.',
  DELETING_PRODUCT:
    'Видалення… Дочекайтеся результату; закриття тимчасово недоступне.',
  PRODUCT_UNAVAILABLE:
    'Не вдалося перевірити продукт. Завантажте його знову перед видаленням.',
  PRODUCT_DELETE_FAILED:
    'Видалення відхилено. Перевірте продукт перед новою спробою.',
  PRODUCT_DELETE_UNCERTAIN:
    'Результат видалення невідомий: сервер міг виконати запит або ще виконувати його. Перевірте поточні дані, не повторюйте видалення автоматично.',
  PRODUCT_DELETE_STILL_UNKNOWN:
    'Продукт поки існує, але попередній запит ще може завершитися. Закрийте вікно; для нової спроби потрібне окреме підтвердження.',
  PRODUCT_DELETED: 'Продукт видалено. Надходження збережено.',
  PRODUCT_REMOVED: 'Продукт більше недоступний. Список оновлюється.',
  PRODUCT_DELETE_REFRESH_FAILED:
    'Видалення підтверджено, але оновити дані не вдалося. Показаний список може бути застарілим; повторіть завантаження, не видалення.',
  INVALID_PRODUCT_ID: 'Указано неправильний номер продукту.',
  PRODUCT_NOT_FOUND: 'Продукт не знайдено. Оновіть список.',
  PRODUCT_NEW: 'Новий',
  PRODUCT_USED: 'Вживаний',
  PRODUCT_COUNT_LABEL: 'Продуктів',
  TYPE_LABEL: 'Тип',
  ORDER_LABEL: 'Надходження',
  WARRANTY_LABEL: 'Гарантія',
  INVENTORY_COUNT_LABEL: 'Кількість продуктів',
  TAB_COUNT_LABEL: 'Активні вкладки',
  TAB_COUNT_PENDING: 'Підключення…',
  TAB_COUNT_UNAVAILABLE: 'Немає з’єднання',
  CLOCK_LABEL: 'Поточний час',
  CLOCK_PENDING: 'Визначення часу…',
  INVALID_ORDER_ID: 'Указано неправильний номер надходження.',
  INVALID_QUERY: 'Параметри запиту вказано неправильно.',
  INVALID_PRODUCT_TYPE: 'Вибрано неправильний тип продукту.',
  RESET_CONFIRMATION_REQUIRED: 'Підтвердьте скидання даних.',
  UNAUTHENTICATED: 'Термін дії сесії завершився. Увійдіть знову.',
  ORDER_NOT_FOUND: 'Надходження не знайдено. Оновіть список.',
  BODY_TOO_LARGE: 'Запит завеликий.',
  JSON_REQUIRED: 'Не вдалося обробити запит. Перевірте дані.',
}

export type MessageKey = keyof typeof ru
export const messages: Record<Locale, Record<MessageKey, string>> = {
  ru,
  en,
  uk,
}

export function translate(locale: Locale, key: string): string {
  return Object.hasOwn(messages[locale], key)
    ? messages[locale][key as MessageKey]
    : messages[locale].SERVICE_UNAVAILABLE
}
