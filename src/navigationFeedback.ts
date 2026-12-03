// Only expected collision feedback is silent; unknown server errors remain visible.
export function isRoutineMovementBlock(message: string): boolean {
  return message === 'A maze wall blocks that route.' ||
    /^(Blue|Red|Green|Gold|Purple|Cyan|Pink|Orange) gate closed\. Ask your partner to hold the (blue|red|green|gold|purple|cyan|pink|orange) pressure plate\.$/.test(message) ||
    /^(Restore power|Drain the airlock|Contact rescue|Release the hatch) to unlock this passage\.$/.test(message)
}
