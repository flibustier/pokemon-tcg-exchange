<script setup lang="ts">
import { t } from '@/services/i18n'
import { cleanCount, MAX_COUNT } from '@/services/utils'

const model = defineModel<number>()

const increase = () => {
  model.value = cleanCount((model.value || 0) + 1)
}
const decrease = () => {
  model.value = cleanCount((model.value || 0) - 1)
}

// The server refuses 2.5, -3 or 300, and the cards changed after it would wait behind it: the model
// only ever gets a count the server takes.
const type = (event: Event) => {
  const input = event.target as HTMLInputElement
  // Half typed, like "-" or "2.": the browser gives no value yet
  if (input.validity.badInput) return
  model.value = cleanCount(input.value)
}

// Leaving the field shows the count kept, when it is not what was typed
const showKept = (event: Event) => {
  const input = event.target as HTMLInputElement
  const kept = model.value === undefined ? '' : String(model.value)
  if (input.value !== kept || input.validity.badInput) input.value = kept
}
</script>

<template>
  <div class="wrap">
    <div class="btns">
      <button
        type="button"
        :aria-label="t('card.decrease')"
        :disabled="(model || 0) < 1"
        @click="decrease"
      />
      <button
        type="button"
        :aria-label="t('card.increase')"
        class="plus-button"
        :disabled="(model || 0) >= MAX_COUNT"
        @click="increase"
      />
    </div>

    <input
      :value="model"
      type="number"
      inputmode="numeric"
      :aria-label="t('card.count')"
      autocomplete="off"
      step="1"
      min="0"
      :max="MAX_COUNT"
      @input="type"
      @change="showKept"
      @blur="showKept"
    />
  </div>
</template>

<style scoped>
.wrap {
  display: flex;
  justify-content: space-evenly;
  align-items: center;
  width: 100%;
}

.btns {
  display: flex;
  gap: 0.5rem;
}

button {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: var(--color-green-soft);
  box-shadow: 0 1px 3px var(--shadow-color);
  position: relative;
  cursor: pointer;
}

button:hover {
  background: var(--color-green-soft-hover);
}

.plus-button::after,
button::before {
  content: '';
  position: absolute;
  background: var(--color-text-muted);
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}

button::before {
  width: 10px;
  height: 2px;
}

.plus-button::after {
  width: 2px;
  height: 10px;
}

button:disabled {
  background: var(--color-disabled-surface);
  cursor: not-allowed;
  box-shadow: none;
}

button:disabled::before,
.plus-button:disabled::after {
  background: var(--color-disabled-text);
}

input {
  height: 24px;
  width: 60px;
  max-width: 100%;
  border: none;
  border-radius: 10px;
  background: var(--color-surface);
  text-align: center;
  font-size: 16px;
  color: var(--color-text-muted);
  box-shadow: 0 0 0 2px var(--input-ring);

  padding: 0;
  -moz-appearance: textfield;
}

/* Remove default number input arrows for Chrome/Safari/Edge */
input::-webkit-outer-spin-button,
input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* Style for focused state */
input:focus {
  outline: none;
  box-shadow: 0 0 0 2px rgba(126, 178, 242, 0.5);
}

/* Style for disabled state */
input:disabled {
  background: var(--color-disabled-surface);
  color: var(--color-disabled-text);
  cursor: not-allowed;
}

@media (max-width: 700px) {
  .wrap {
    flex-direction: column-reverse;
    gap: 0.5rem;
  }
}
</style>
