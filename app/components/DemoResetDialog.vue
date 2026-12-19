<script setup lang="ts">
import { onBeforeUnmount, onMounted, useId, useTemplateRef, watch } from 'vue'
import type { DemoResetState } from '~/inventory/demo-reset'
import { useAppI18n } from '~/composables/useAppI18n'
const props = defineProps<{ state: DemoResetState }>()
const emit = defineEmits<{ cancel: []; confirm: []; refresh: []; closed: [] }>()
const { message } = useAppI18n()
const id = useId()
const dialog = useTemplateRef('dialog')
const status = useTemplateRef('status')
const read = useTemplateRef('read')
let dying = false
function sync() {
  if (!dialog.value) return
  if (props.state.open && !dialog.value.open) dialog.value.showModal()
  else if (!props.state.open && dialog.value.open) dialog.value.close()
}
onMounted(sync)
watch(() => props.state.open, sync, { flush: 'post' })
watch(
  () => props.state.status,
  (value) => {
    if (
      dialog.value?.open &&
      (value === 'submitting' ||
        (value === 'checking' && read.value === document.activeElement))
    )
      status.value?.focus()
  },
)
function cancel(event: Event) {
  if (props.state.status === 'submitting') event.preventDefault()
}
function closed() {
  if (dying) return
  if (props.state.open) emit('cancel')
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
    class="reset-dialog border-0 rounded"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="`${id}-warning ${id}-status`"
    :closedby="state.status === 'submitting' ? 'none' : 'closerequest'"
    data-testid="demo-reset-dialog"
    @cancel="cancel"
    @close="closed"
  >
    <template v-if="state.open">
      <header class="dialog-header">
        <h1 :id="`${id}-title`" class="h5 mb-0">
          {{ message('RESET_CONFIRM_TITLE') }}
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
        <p :id="`${id}-warning`">{{ message('RESET_SHARED_WARNING') }}</p>
        <p
          :id="`${id}-status`"
          ref="status"
          tabindex="-1"
          class="dialog-status"
          :role="
            state.status === 'rejected' || state.status === 'uncertain'
              ? 'alert'
              : 'status'
          "
        >
          {{
            state.errorCode
              ? message(state.errorCode)
              : state.status === 'submitting'
                ? message('RESET_PENDING')
                : state.status === 'checking'
                  ? message('RESET_CHECKING')
                  : state.status === 'checked'
                    ? message('RESET_CHECKED_UNKNOWN')
                    : state.outcome === 'unknown'
                      ? message(
                          state.refresh === 'error'
                            ? 'RESET_UNKNOWN_REFRESH_FAILED'
                            : state.refresh === 'ready'
                              ? 'RESET_CHECKED_UNKNOWN'
                              : 'RESET_UNCERTAIN',
                        )
                      : ''
          }}
        </p>
        <button
          v-if="['uncertain', 'checking'].includes(state.status)"
          ref="read"
          type="button"
          class="btn btn-outline-secondary"
          :disabled="state.status === 'checking'"
          data-testid="reset-check-inventory"
          @click="emit('refresh')"
        >
          {{ message('RESET_READ_CURRENT') }}
        </button>
      </div>
      <footer class="dialog-footer">
        <button
          type="button"
          class="btn btn-outline-secondary"
          autofocus
          :disabled="state.status === 'submitting'"
          data-testid="cancel-demo-reset"
          @click="dialog?.close()"
        >
          {{ message('CANCEL_DELETE') }}
        </button>
        <button
          type="button"
          class="btn btn-danger"
          :disabled="state.status !== 'ready'"
          data-testid="confirm-demo-reset"
          @click="emit('confirm')"
        >
          {{ message('RESTORE_DEMO_DATA') }}
        </button>
      </footer>
    </template>
  </dialog>
</template>

<style scoped>
.reset-dialog {
  inline-size: min(42rem, calc(100% - 2rem));
  max-block-size: calc(100dvh - 2rem);
  padding: 0;
  color: #34454e;
  overflow: auto;
}
.reset-dialog:modal {
  overscroll-behavior: contain;
}
.reset-dialog::backdrop {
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
.dialog-content {
  padding: 0 1.5rem 1.5rem;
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
  background: #f4f6f7;
}
button {
  min-block-size: 2.75rem;
}
</style>
