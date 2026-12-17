// Russian message keys for Task 4.1; RU/EN/UK integration is Task 4.3.
const messages = {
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
} as const

export function sessionMessage(key: string): string {
  return messages[key as keyof typeof messages] ?? messages.SERVICE_UNAVAILABLE
}
