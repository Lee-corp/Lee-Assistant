import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_URL } from "~Shared/Api";
import { type EventSourceMessage, fetchEventSource, type FetchEventSourceInit } from "@microsoft/fetch-event-source";
import { type ChatMessage } from "~Shared/Types";
import { useAuthContext } from "~Shared/Context";

/**
 * Hook to gradually animate text output character by character.
 * @param characterInterval ms delay between each character.
 */
function useAnimatedText(characterInterval = 10) {
  const [message, setMessage] = useState('')
  const queueRef = useRef<string[]>([])
  const fullMessageRef = useRef<string>('')
  const animatingRef = useRef(false)
  const timeoutRef = useRef<number>(undefined)

  // Internal function to dequeue and display the next character in the queue.
  const doAnimation = useCallback(() => {
    if (queueRef.current.length > 0) {
      const nextChar = queueRef.current.shift()!
      setMessage(prev => prev + nextChar)
      timeoutRef.current = window.setTimeout(doAnimation, characterInterval)
    } else {
      animatingRef.current = false
    }
  }, [characterInterval])

  // Add a chunk of text to the animation queue and start animating if idle.
  const addPart = useCallback((textPart: string) => {
    queueRef.current.push(...Array.from(textPart))
    fullMessageRef.current += textPart
    if (!animatingRef.current) {
      animatingRef.current = true
      doAnimation()
    }
  }, [doAnimation])

  // Reset animation state: clear timeout, queue, and displayed text.
  const reset = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = undefined
    }
    queueRef.current = []
    fullMessageRef.current = ''
    animatingRef.current = false
    setMessage('')
  }, [])

  // Immediately display the full text (skip character-by-character animation).
  const set = useCallback((fullText: string) => {
    reset()
    fullMessageRef.current = fullText
    setMessage(fullText)
  }, [reset, doAnimation])

  // Complete animation immediately by flushing the full text to display.
  const terminate = useCallback(() => {
    const fullMessage = fullMessageRef.current
    reset()
    setMessage(fullMessage)
  }, [reset])

  // Validate that the assembled animated message matches the expected full text.
  const validate = useCallback((finalMessage: string) => {
    return finalMessage === fullMessageRef.current
  }, [])

  return { set, reset, terminate, message, addPart, validate }
}

interface PostProcessedData {
   buttons?: ChatMessage['buttons'],
   // visualization?: Visualization[]
}

interface CommonState {
  conversationId: string,
}

interface MessageStateIdle {
  state: 'idle'
}
interface MessageStateLoading extends CommonState {
  state: 'loading',
}
interface MessageStateDelta extends CommonState {
  state: 'message',
  isError?: boolean
}
interface MessageStateError extends CommonState {
  state: 'error',
}
interface MessageStateSuccess extends CommonState {
  state: 'success',
  postProcessedData?: PostProcessedData
}
type MessageState =
  | MessageStateIdle
  | MessageStateLoading
  | MessageStateDelta
  | MessageStateError
  | MessageStateSuccess

type Event =
  | 'started'
  | 'error'
  | 'completed'
  | 'loading'
  | 'text-output-begin'
  | 'text-output-part'
  | 'text-output-done'
  | 'text-refusal-begin'
  | 'text-refusal-part'
  | 'text-refusal-done'
  // | 'post-processing'

interface MessageOptions {
  // postProcessing?: boolean,
}
/**
 * Main hook to manage streaming chat messages with animated text and post-processing.
 * @param conversationId ID of the conversation to send messages to.
 * @param options configuration for post-processing behavior.
 */
export default function useMessage(options: MessageOptions = {}) {
  // Merge provided options with defaults.
  const defaultOptions = {}
  const fullOptions: Required<MessageOptions> = { ...defaultOptions, ...options }

  const {token} = useAuthContext()
  const { message, set, reset: resetAnimation, addPart, terminate, validate } = useAnimatedText()

  const [state, setState] = useState<MessageState>({state: 'idle'})

  function reset() {
    setState({state: 'idle'})
    resetAnimation()
  }

  const handleMessage: FetchEventSourceInit['onmessage'] = useCallback((ev: EventSourceMessage) => {
    if (!ev.event) return;
      // Log events of interest for debugging.
      // Convert custom newline placeholders to actual newline characters.
      const data = ev.data.replaceAll('[[NEWLINE]]', '\n')
      let isError = false
      let message = ''
      let newState: MessageState['state'] = 'idle'
      let postProcessedData: PostProcessedData | undefined = undefined
      switch (ev.event) {
        case 'started':
          // Processing has started on the server side.
          newState = 'loading'
          set('Processing your request..')
          break
        case 'error':
          // An error occurred; display the error text.
          newState = 'error'
          set(data)
          break
        case 'completed':
          // Server finished sending data for this message.
          newState = 'success'
          terminate()

          break
        case 'loading':
          // Server sent an intermediate loading update.
          newState = 'loading'
          set(data)
          break
        case 'text-output-begin':
          // Begin streaming a normal message; reset any existing animation.
          resetAnimation()
          newState = 'message'
          break
        case 'text-output-part':
          // Add the next part of the normal message to the animated queue.
          newState = 'message'
          addPart(data)
          break
        case 'text-output-done':
          // Finished streaming normal message parts; validate integrity.
          if (!validate(data)) {
            console.warn('found difference between the assembled message and the full one.')
          }
          newState = 'message'
          break
        case 'text-refusal-begin':
          // Begin streaming a refusal or error message; clear animation.
          resetAnimation()
          newState = 'message'
          isError = true
          break
        case 'text-refusal-part':
          // Add the next part of the refusal message to the animated queue.
          addPart(data)
          newState = 'message'
          isError = true
          break
        case 'text-refusal-done':
          // Finished streaming refusal message; validate integrity.
          if (!validate(data)) {
            console.warn('found difference between the assembled refusal message and the full one.')
          }
          newState = 'message'
          isError = true
          break
        // case 'post-processing':
        //   // Post-processing step complete; parse returned data.
        //   terminate() // terminate the animation

        //   newState = 'success'
        //   postProcessedData = JSON.parse(data)
        //   break
        default:
          newState = 'error'
          console.error(`Found invalid event: '${ev.event}'`)
          message = "An unknown error occured"
      }

      setState(prevState => {
        if (prevState.state === 'idle') throw "Invalid prev state 'idle' while processing event: " + ev.event

        if (newState === 'success') {
          if (prevState.state !== 'message') throw `Invalid state before success. expected 'message', found '${prevState.state}'`

          if (prevState.isError) {
            newState = 'error'
          }
        }

        const commonState = {
          conversationId: prevState.conversationId,
        }

        if (newState === 'message') {
          return {
            ...commonState,
            state: newState,
            isError,
          }
        }

        return {
          ...commonState,
          state: newState,
          message,
          ...(newState === 'success'? {
            postProcessedData
          }: {})
        }
      })
  }, [message, terminate, addPart, set, resetAnimation])

  const sendMessage = useCallback(async (conversationId: string, input: string) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    // We need to set the conversationId here so that we can pass it from state to state
    set('Sending your request...')
    setState({state: 'loading', conversationId})
    await fetchEventSource(
      `${BASE_URL}/chat/${conversationId}/message/stream?input=${encodeURIComponent(input)}`,
      {
        method: 'GET',
        headers,
        onmessage: (e) => handleMessage?.(e),
        openWhenHidden: true,
      }
    )
  }, [handleMessage])

  const sendAudioMessage = useCallback(async (conversationId: string, audioBlob: Blob) => {
    const headers: Record<string, string> = {}
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const formData = new FormData()
    formData.append('audio', audioBlob, 'recording.webm')

    set('Sending your voice message...')
    setState({state: 'loading', conversationId})
    await fetchEventSource(
      `${BASE_URL}/chat/${conversationId}/message/audio-stream`,
      {
        method: 'POST',
        headers,
        body: formData,
        onmessage: (e) => handleMessage?.(e),
        openWhenHidden: true,
      }
    )
  }, [handleMessage])

  return {
    sendMessage,
    sendAudioMessage,
    message,
    state,
    reset,
  }
}
