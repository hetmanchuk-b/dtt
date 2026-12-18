<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import type { OrderDeletionState } from '~/inventory/order-deletion'
import { useAppI18n } from '~/composables/useAppI18n'
const props = defineProps<{ state: OrderDeletionState }>()
const emit = defineEmits<{ cancel: []; confirm: []; retry: []; closed: [] }>()
const { message } = useAppI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
const status = useTemplateRef('status')
const retry = useTemplateRef('retry')
let dying = false
function sync() {
  if (!dialog.value) return
  if (props.state.id !== null && !dialog.value.open) dialog.value.showModal()
  else if (props.state.id === null && dialog.value.open) dialog.value.close()
}
onMounted(sync)
watch(() => props.state.id, sync, { flush: 'post' })
watch(
  () => props.state.status,
  (value) => {
    // Keep focus inside stable content before both action buttons become disabled.
    if (
      dialog.value?.open &&
      (value === 'submitting' ||
        (retry.value === document.activeElement &&
          ['loading', 'checking'].includes(value)))
    )
      status.value?.focus()
  },
)
function cancel(event: Event) {
  if (props.state.status === 'submitting') event.preventDefault()
}
function closed() {
  if (dying) return
  if (props.state.id !== null) emit('cancel')
  emit('closed')
}
onBeforeUnmount(() => {
  dying = true
  dialog.value?.close()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="delete-dialog border-0 rounded"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-warning ${id}-status`"
    :closedby="state.status === 'submitting' ? 'none' : 'closerequest'"
    data-testid="order-delete-dialog"
    @cancel="cancel"
    @close="closed"
  >
    <template v-if="state.id !== null">
      <header class="dialog-header">
        <h1 :id="`${id}-title`" class="h5 mb-0">
          {{ message('CONFIRM_ORDER_DELETE') }}
        </h1>
        <button
          type="button"
          class="btn btn-outline-secondary close-button"
          :disabled="state.status === 'submitting'"
          :aria-label="message('CANCEL_DELETE')"
          @click="dialog?.close()"
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div class="dialog-content">
        <p class="target-title">{{ state.order?.title ?? state.title }}</p>
        <p :id="`${id}-warning`">
          <template v-if="state.order"
            >{{ message('DELETE_WARNING_START') }}
            <strong data-testid="delete-product-count">{{
              state.order.productCount
            }}</strong>{{ message('DELETE_WARNING_END') }}</template
          >
          <template v-else>{{ message('DELETE_REVALIDATE') }}</template>
        </p>
        <p
          :id="`${id}-status`"
          ref="status"
          tabindex="-1"
          :role="state.errorCode ? 'alert' : 'status'"
          class="dialog-status"
        >
          {{
            state.errorCode
              ? message(state.errorCode)
              : state.status === 'submitting'
                ? message('DELETING_ORDER')
                : state.status === 'loading' || state.status === 'checking'
                  ? message('LOADING_INVENTORY')
                  : ''
          }}
        </p>
        <button
          v-if="state.status === 'error' || state.status === 'uncertain'"
          ref="retry"
          type="button"
          class="btn btn-outline-secondary"
          @click="emit('retry')"
        >
          {{
            message(
              state.status === 'uncertain'
                ? 'CHECK_DELETE_RESULT'
                : 'RETRY_INVENTORY',
            )
          }}
        </button>
      </div>
      <footer class="dialog-footer">
        <button
          type="button"
          class="btn btn-outline-light"
          autofocus
          :disabled="state.status === 'submitting'"
          @click="dialog?.close()"
        >
          {{ message('CANCEL_DELETE') }}
        </button>
        <button
          type="button"
          class="btn btn-light text-danger"
          :disabled="state.status !== 'ready'"
          data-testid="confirm-order-delete"
          @click="emit('confirm')"
        >
          {{ message('DELETE_ORDER') }}
        </button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
.delete-dialog {
  inline-size: min(48rem, calc(100% - 2rem));
  max-block-size: calc(100dvh - 2rem);
  padding: 0;
  color: #34454e;
  overflow: auto;
}
.delete-dialog:modal {
  overscroll-behavior: contain;
}
.delete-dialog::backdrop {
  background: #334d5b80;
  overflow: hidden;
  overscroll-behavior: contain;
}
.dialog-header {
  display: flex;
  align-items: start;
  gap: 1rem;
  padding: 1.5rem;
}
.dialog-header h1 {
  flex: 1;
  line-height: 1.5;
}
.close-button {
  border-radius: 50%;
  font-size: 1.25rem;
}
.dialog-content {
  padding: 0 1.5rem 1.5rem;
}
.target-title {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.dialog-status {
  min-block-size: 1.5rem;
}
.dialog-footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 1rem;
  padding: 1.5rem;
  background: #487715;
}
.dialog-footer button {
  min-inline-size: 8rem;
}
button {
  min-block-size: 2.75rem;
}
</style>
