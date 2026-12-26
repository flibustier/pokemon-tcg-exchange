<script setup lang="ts">
import { parseFriendID } from '@/services/utils'

const friendID = defineModel<string>({ required: true })

const type = (event: Event) => {
  const input = event.target as HTMLInputElement
  const typed = parseFriendID(input.value)
  // Only when something was taken out: writing the value moves the cursor to the end
  if (input.value !== typed) input.value = typed
  friendID.value = typed
}
</script>

<template>
  <input
    :value="friendID"
    required
    type="text"
    inputmode="numeric"
    autocomplete="off"
    placeholder="0000000000000000"
    pattern="\d{16}"
    @input="type"
  />
</template>
