<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
const { message, locale } = useAppI18n()

const props = defineProps<{ pending: boolean; errorCode: string | null }>()
const emit = defineEmits<{
  submit: [credentials: { username: string; password: string }]
  clearError: []
}>()
const username = ref('')
const password = ref('')
const showPassword = ref(false)
const usernameInvalid = ref(false)
const passwordInvalid = ref(false)
const summary = useTemplateRef('summary')
const usernameInput = useTemplateRef('usernameInput')
const passwordInput = useTemplateRef('passwordInput')
watch(locale, () => {
  if (usernameInvalid.value)
    usernameInput.value?.setCustomValidity(message('REQUIRED_FIELD'))
  if (passwordInvalid.value)
    passwordInput.value?.setCustomValidity(message('REQUIRED_FIELD'))
})

function submit() {
  if (!props.pending)
    emit('submit', { username: username.value, password: password.value })
}
function clearField(event: Event) {
  const input = event.target as HTMLInputElement
  input.setCustomValidity('')
  if (input.name === 'username') usernameInvalid.value = false
  else passwordInvalid.value = false
  emit('clearError')
}
function invalid(event: Event) {
  const input = event.target as HTMLInputElement
  input.setCustomValidity(message('REQUIRED_FIELD'))
  if (input.name === 'username') usernameInvalid.value = true
  else passwordInvalid.value = true
}
watch(
  () => props.errorCode,
  async (code) => {
    if (code) {
      await nextTick()
      summary.value?.focus()
    }
  },
)
watch(
  () => props.pending,
  (pending, previous) => {
    if (previous && !pending) password.value = ''
  },
)
onBeforeUnmount(() => {
  password.value = ''
})
</script>

<template>
  <form
    action="/api/auth/login"
    method="post"
    aria-labelledby="login-title"
    :aria-busy="pending"
    @submit.prevent="submit"
    @invalid.capture="invalid"
  >
    <h1 id="login-title" class="h3 mb-4">{{ message('LOGIN_TITLE') }}</h1>
    <div
      ref="summary"
      tabindex="-1"
      role="alert"
      :class="{ 'alert alert-danger': errorCode }"
      data-testid="login-error"
    >
      {{ errorCode ? message(errorCode) : '' }}
    </div>
    <div class="mb-3">
      <label for="username" class="form-label"
        >{{ message('USERNAME') }} *</label
      >
      <input
        id="username"
        ref="usernameInput"
        v-model="username"
        class="form-control"
        name="username"
        type="text"
        required
        maxlength="128"
        autocomplete="username"
        autocapitalize="none"
        autocorrect="off"
        :spellcheck="false"
        :readonly="pending"
        :aria-invalid="usernameInvalid"
        :aria-describedby="usernameInvalid ? 'username-error' : undefined"
        @input="clearField"
      />
      <p v-if="usernameInvalid" id="username-error" class="text-danger mb-0">
        {{ message('REQUIRED_FIELD') }}
      </p>
    </div>
    <div class="mb-3">
      <label for="password" class="form-label"
        >{{ message('PASSWORD') }} *</label
      >
      <input
        id="password"
        ref="passwordInput"
        v-model="password"
        class="form-control"
        name="password"
        :type="showPassword ? 'text' : 'password'"
        required
        maxlength="128"
        autocomplete="current-password"
        :readonly="pending"
        :aria-invalid="passwordInvalid"
        :aria-describedby="passwordInvalid ? 'password-error' : undefined"
        @input="clearField"
      />
      <p v-if="passwordInvalid" id="password-error" class="text-danger mb-0">
        {{ message('REQUIRED_FIELD') }}
      </p>
      <button
        type="button"
        class="btn btn-link px-0"
        :aria-pressed="showPassword"
        @click="showPassword = !showPassword"
      >
        {{ message(showPassword ? 'HIDE_PASSWORD' : 'SHOW_PASSWORD') }}
      </button>
    </div>
    <button type="submit" class="btn btn-primary w-100" :disabled="pending">
      {{ message(pending ? 'SIGNING_IN' : 'SIGN_IN') }}
    </button>
    <noscript>{{ message('NO_JAVASCRIPT') }}</noscript>
  </form>
</template>

<style scoped>
.form-control,
button {
  min-block-size: 3rem;
}
.form-control {
  border-color: #767676;
}
.form-control:user-invalid {
  border-color: #b02a37;
}
</style>
