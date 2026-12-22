<script setup lang="ts">
import {
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
import {
  localCalendarDay,
  validCreationDay,
  type OrderCreationInput,
  type OrderCreationState,
} from '~/inventory/order-creation'
const props = defineProps<{ state: OrderCreationState }>()
const emit = defineEmits<{
  cancel: []
  submit: [input: OrderCreationInput]
  check: []
}>()
const { message } = useAppI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
const titleInput = useTemplateRef('titleInput')
const dateInput = useTemplateRef('dateInput')
const status = useTemplateRef('status')
const title = ref('')
const description = ref('')
const date = ref('')
const titleInvalid = ref(false)
const dateInvalid = ref(false)
let dying = false
function sync() {
  if (!dialog.value) return
  if (props.state.open && !dialog.value.open) {
    title.value = ''
    description.value = ''
    date.value = localCalendarDay()
    titleInvalid.value = dateInvalid.value = false
    dialog.value.showModal()
  } else if (!props.state.open && dialog.value.open) dialog.value.close()
}
onMounted(sync)
watch(() => props.state.open, sync, { flush: 'post' })
watch(
  () => props.state.status,
  (value) => {
    if (dialog.value?.open && ['submitting', 'checking'].includes(value))
      status.value?.focus()
  },
)
function submit() {
  if (!['ready', 'rejected'].includes(props.state.status)) return
  titleInvalid.value = !title.value.trim()
  dateInvalid.value = !validCreationDay(date.value)
  if (titleInvalid.value) {
    titleInput.value?.focus()
    return
  }
  if (dateInvalid.value) {
    dateInput.value?.focus()
    return
  }
  emit('submit', {
    title: title.value,
    description: description.value,
    date: date.value,
  })
}
function cancel(event: Event) {
  if (props.state.status === 'submitting') event.preventDefault()
}
function closed() {
  if (!dying && props.state.open) emit('cancel')
}
onBeforeUnmount(() => {
  dying = true
  dialog.value?.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="create-dialog border-0 rounded"
    :aria-labelledby="`${id}-title`"
    :closedby="state.status === 'submitting' ? 'none' : 'closerequest'"
    data-testid="order-create-dialog"
    @cancel="cancel"
    @close="closed"
  >
    <form
      v-if="state.open"
      method="post"
      action="/api/orders"
      @submit.prevent="submit"
    >
      <header class="dialog-header">
        <h1 :id="`${id}-title`" class="h5 mb-0">{{ message('ADD_ORDER') }}</h1>
        <button
          type="button"
          class="btn btn-outline-secondary"
          :disabled="state.status === 'submitting'"
          :aria-label="message('CANCEL_DELETE')"
          @click="dialog?.close()"
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div class="dialog-content">
        <fieldset
          :disabled="
            ['submitting', 'uncertain', 'checking'].includes(state.status)
          "
        >
          <legend class="visually-hidden">
            {{ message('ORDER_FORM_FIELDS') }}
          </legend>
          <div class="mb-3">
            <label :for="`${id}-name`" class="form-label">{{
              message('ORDER_TITLE_FIELD')
            }}</label>
            <input
              :id="`${id}-name`"
              ref="titleInput"
              v-model="title"
              name="title"
              class="form-control"
              required
              maxlength="255"
              autofocus
              :aria-invalid="titleInvalid"
              :aria-describedby="titleInvalid ? `${id}-title-error` : undefined"
              @invalid="titleInvalid = true"
              @input="titleInvalid = false"
            />
            <p
              v-if="titleInvalid"
              :id="`${id}-title-error`"
              class="text-danger mt-1"
            >
              {{ message('REQUIRED_FIELD') }}
            </p>
          </div>
          <div class="mb-3">
            <label :for="`${id}-description`" class="form-label">{{
              message('ORDER_DESCRIPTION_FIELD')
            }}</label>
            <textarea
              :id="`${id}-description`"
              v-model="description"
              name="description"
              class="form-control"
              rows="3"
              maxlength="2000"
            />
          </div>
          <div class="mb-3">
            <label :for="`${id}-date`" class="form-label">{{
              message('ORDER_DATE_FIELD')
            }}</label>
            <input
              :id="`${id}-date`"
              ref="dateInput"
              v-model="date"
              name="date"
              type="date"
              class="form-control"
              required
              min="0001-01-01"
              max="9999-12-31"
              :aria-invalid="dateInvalid"
              :aria-describedby="dateInvalid ? `${id}-date-error` : undefined"
              @invalid="dateInvalid = true"
              @input="dateInvalid = false"
            />
            <p
              v-if="dateInvalid"
              :id="`${id}-date-error`"
              class="text-danger mt-1"
            >
              {{ message('INVALID_ORDER_DATE') }}
            </p>
          </div>
        </fieldset>
        <p
          ref="status"
          tabindex="-1"
          :role="state.errorCode ? 'alert' : 'status'"
          class="dialog-status"
        >
          {{
            state.errorCode
              ? message(state.errorCode)
              : state.status === 'submitting'
                ? message('CREATING_ORDER')
                : ''
          }}
        </p>
        <button
          v-if="state.status === 'uncertain' || state.status === 'checking'"
          type="button"
          class="btn btn-outline-secondary"
          :disabled="state.status === 'checking'"
          data-testid="check-order-create"
          @click="emit('check')"
        >
          {{ message('RESET_READ_CURRENT') }}
        </button>
      </div>
      <footer class="dialog-footer">
        <button
          type="button"
          class="btn btn-outline-secondary"
          :disabled="state.status === 'submitting'"
          data-testid="cancel-order-create"
          @click="dialog?.close()"
        >
          {{ message('CANCEL_DELETE') }}
        </button>
        <button
          type="submit"
          class="btn btn-success"
          :disabled="!['ready', 'rejected'].includes(state.status)"
          data-testid="confirm-order-create"
        >
          {{ message('CREATE_ORDER') }}
        </button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
.create-dialog {
  inline-size: min(38rem, calc(100% - 2rem));
  max-block-size: calc(100dvh - 2rem);
  padding: 0;
  color: #34454e;
  overflow: auto;
}
.create-dialog:modal {
  overscroll-behavior: contain;
}
.create-dialog::backdrop {
  background: #334d5b80;
  overflow: hidden;
  overscroll-behavior: contain;
}
.dialog-header {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1.5rem;
}
.dialog-header h1 {
  flex: 1;
}
.dialog-content {
  padding: 0 1.5rem;
}
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 1rem;
  padding: 1.5rem;
}
.dialog-status {
  min-block-size: 1.5rem;
}
fieldset {
  min-inline-size: 0;
}
input,
textarea {
  min-inline-size: 0;
  font-size: 1rem;
}
button {
  min-block-size: 2.75rem;
}
[aria-invalid='true'] {
  border-color: #b02a37;
}
</style>
