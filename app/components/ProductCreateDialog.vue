<script setup lang="ts">
import {
  onBeforeUnmount,
  onMounted,
  reactive,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { productTypes, productMoney } from '../../shared/product-creation.mjs'
import { validCreationDay } from '~/inventory/order-creation'
import type {
  ProductCreationInput,
  ProductCreationState,
} from '~/inventory/product-creation'
import { useAppI18n } from '~/composables/useAppI18n'
const props = defineProps<{ state: ProductCreationState }>()
const emit = defineEmits<{
  cancel: []
  submit: [input: ProductCreationInput]
  check: []
}>()
const { message } = useAppI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
const form = useTemplateRef('form')
const status = useTemplateRef('status')
const empty = () => ({
  title: '',
  type: '',
  serialNumber: '',
  isNew: '1',
  guaranteeStart: '',
  guaranteeEnd: '',
  USD: '',
  UAH: '',
})
const fields = reactive(empty())
type Field = keyof typeof fields
const errors = reactive<Partial<Record<Field, string>>>({})
const labels: Record<Field, string> = {
  title: 'PRODUCT_TITLE_LABEL',
  type: 'TYPE_LABEL',
  serialNumber: 'SERIAL_NUMBER_LABEL',
  isNew: 'CONDITION_LABEL',
  guaranteeStart: 'PRODUCT_WARRANTY_START',
  guaranteeEnd: 'PRODUCT_WARRANTY_END',
  USD: 'PRICE_USD_LABEL',
  UAH: 'PRICE_UAH_LABEL',
}
const textFields = [
  'title',
  'serialNumber',
  'guaranteeStart',
  'guaranteeEnd',
  'USD',
  'UAH',
] as const
let dying = false
function reset() {
  Object.assign(fields, empty())
  for (const key of Object.keys(errors) as Field[]) errors[key] = undefined
}
function sync() {
  if (!dialog.value) return
  if (props.state.id !== null && !dialog.value.open) {
    reset()
    dialog.value.showModal()
  } else if (props.state.id === null && dialog.value.open) {
    dialog.value.close()
    reset()
  }
}
onMounted(sync)
watch(() => props.state.id, sync, { flush: 'post' })
watch(
  () => props.state.status,
  (value) => {
    if (dialog.value?.open && ['submitting', 'checking'].includes(value))
      status.value?.focus()
  },
)
function invalid(event: Event) {
  const field = (event.target as HTMLInputElement).name as Field
  errors[field] =
    field === 'guaranteeStart' || field === 'guaranteeEnd'
      ? 'INVALID_PRODUCT_WARRANTY'
      : field === 'USD' || field === 'UAH'
        ? 'INVALID_PRODUCT_PRICE'
        : field === 'serialNumber'
          ? 'INVALID_PRODUCT_SERIAL'
          : 'REQUIRED_FIELD'
}
function submit() {
  if (!['ready', 'rejected'].includes(props.state.status)) return
  for (const key of Object.keys(errors) as Field[]) errors[key] = undefined
  if (!fields.title.trim()) errors.title = 'REQUIRED_FIELD'
  if (!(productTypes as readonly string[]).includes(fields.type))
    errors.type = 'REQUIRED_FIELD'
  if (
    !/^\d+$/.test(fields.serialNumber) ||
    Number(fields.serialNumber) > 2147483647
  )
    errors.serialNumber = 'INVALID_PRODUCT_SERIAL'
  if (!validCreationDay(fields.guaranteeStart))
    errors.guaranteeStart = 'INVALID_PRODUCT_WARRANTY'
  if (
    !validCreationDay(fields.guaranteeEnd) ||
    fields.guaranteeEnd < fields.guaranteeStart
  )
    errors.guaranteeEnd = 'INVALID_PRODUCT_WARRANTY'
  for (const currency of ['USD', 'UAH'] as const)
    if (productMoney(fields[currency]) === null)
      errors[currency] = 'INVALID_PRODUCT_PRICE'
  const first = (Object.keys(errors) as Field[]).find((field) => errors[field])
  if (first) {
    ;(form.value?.elements.namedItem(first) as HTMLElement | null)?.focus()
    return
  }
  emit('submit', {
    title: fields.title,
    type: fields.type,
    serialNumber: Number(fields.serialNumber),
    isNew: Number(fields.isNew) as 0 | 1,
    guarantee: { start: fields.guaranteeStart, end: fields.guaranteeEnd },
    price: { USD: fields.USD, UAH: fields.UAH },
  })
}
function cancel(event: Event) {
  if (props.state.status === 'submitting') event.preventDefault()
}
function closed() {
  if (!dying && props.state.id !== null) emit('cancel')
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
    data-testid="product-create-dialog"
    @cancel="cancel"
    @close="closed"
  >
    <form
      v-if="state.id !== null"
      ref="form"
      method="post"
      :action="`/api/orders/${state.id}/products`"
      @submit.prevent="submit"
      @invalid.capture="invalid"
    >
      <header class="dialog-header">
        <h1 :id="`${id}-title`" class="h5 mb-0">
          {{ message('ADD_PRODUCT') }}
        </h1>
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
        <p class="parent-title">
          {{ message('ORDER_LABEL') }}: {{ state.title }}
        </p>
        <p>{{ message('PRODUCT_FORM_REQUIRED') }}</p>
        <fieldset
          :disabled="
            ['submitting', 'uncertain', 'checking'].includes(state.status)
          "
        >
          <legend class="visually-hidden">
            {{ message('PRODUCT_FORM_FIELDS') }}
          </legend>
          <div v-for="field in textFields" :key="field" class="mb-3">
            <label :for="`${id}-${field}`" class="form-label">{{
              message(labels[field])
            }}</label>
            <p
              v-if="field === 'serialNumber'"
              :id="`${id}-serial-hint`"
              class="form-text"
            >
              {{ message('PRODUCT_SERIAL_HINT') }}
            </p>
            <p
              v-if="field === 'USD' || field === 'UAH'"
              :id="`${id}-${field}-hint`"
              class="form-text"
            >
              {{ message('PRODUCT_PRICE_HINT') }}
            </p>
            <input
              :id="`${id}-${field}`"
              v-model="fields[field]"
              :name="field"
              :type="field.startsWith('guarantee') ? 'date' : 'text'"
              class="form-control"
              required
              :autofocus="field === 'title'"
              :maxlength="
                field === 'title'
                  ? 255
                  : field === 'serialNumber'
                    ? 10
                    : field === 'USD' || field === 'UAH'
                      ? 20
                      : undefined
              "
              :inputmode="
                field === 'serialNumber'
                  ? 'numeric'
                  : field === 'USD' || field === 'UAH'
                    ? 'decimal'
                    : undefined
              "
              :pattern="
                field === 'serialNumber'
                  ? '[0-9]+'
                  : field === 'USD' || field === 'UAH'
                    ? '[0-9]+(\\.[0-9]{1,2})?'
                    : undefined
              "
              :min="
                field === 'guaranteeEnd'
                  ? fields.guaranteeStart || '0001-01-01'
                  : field === 'guaranteeStart'
                    ? '0001-01-01'
                    : undefined
              "
              :max="field.startsWith('guarantee') ? '9999-12-31' : undefined"
              :aria-invalid="Boolean(errors[field])"
              :aria-describedby="
                [
                  field === 'serialNumber'
                    ? `${id}-serial-hint`
                    : field === 'USD' || field === 'UAH'
                      ? `${id}-${field}-hint`
                      : '',
                  errors[field] ? `${id}-${field}-error` : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined
              "
              @input="errors[field] = undefined"
            />
            <p
              v-if="errors[field]"
              :id="`${id}-${field}-error`"
              class="text-danger mt-1"
            >
              {{ message(errors[field]!) }}
            </p>
          </div>
          <div class="mb-3">
            <label :for="`${id}-type`" class="form-label">{{
              message('TYPE_LABEL')
            }}</label>
            <select
              :id="`${id}-type`"
              v-model="fields.type"
              name="type"
              class="form-select"
              required
              :aria-invalid="Boolean(errors.type)"
              :aria-describedby="errors.type ? `${id}-type-error` : undefined"
              @change="errors.type = undefined"
            >
              <option value="" disabled>
                {{ message('SELECT_PRODUCT_TYPE') }}
              </option>
              <option v-for="type in productTypes" :key="type" :value="type">
                {{ type }}
              </option>
            </select>
            <p
              v-if="errors.type"
              :id="`${id}-type-error`"
              class="text-danger mt-1"
            >
              {{ message(errors.type) }}
            </p>
          </div>
          <div class="mb-3">
            <label :for="`${id}-condition`" class="form-label">{{
              message('CONDITION_LABEL')
            }}</label>
            <select
              :id="`${id}-condition`"
              v-model="fields.isNew"
              name="isNew"
              class="form-select"
              required
            >
              <option value="1">{{ message('PRODUCT_NEW') }}</option>
              <option value="0">{{ message('PRODUCT_USED') }}</option>
            </select>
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
                ? message('CREATING_PRODUCT')
                : ''
          }}
        </p>
        <button
          v-if="state.status === 'uncertain' || state.status === 'checking'"
          type="button"
          class="btn btn-outline-secondary"
          :disabled="state.status === 'checking'"
          data-testid="check-product-create"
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
          data-testid="cancel-product-create"
          @click="dialog?.close()"
        >
          {{ message('CANCEL_DELETE') }}
        </button>
        <button
          type="submit"
          class="btn btn-success"
          :disabled="!['ready', 'rejected'].includes(state.status)"
          data-testid="confirm-product-create"
        >
          {{ message('CREATE_PRODUCT') }}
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
.parent-title {
  font-weight: 600;
  overflow-wrap: anywhere;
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
select {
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
