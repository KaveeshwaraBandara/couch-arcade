// How good the connection to the host is, from a ping's round-trip time in milliseconds.
// null means no answer at all.
export function connectionLevel(rtt) {
  if (rtt == null) return "bad";
  if (rtt < 150) return "good";
  if (rtt < 400) return "ok";
  return "bad";
}
