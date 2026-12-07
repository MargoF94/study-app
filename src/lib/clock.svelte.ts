// The time now, updated every second while something on screen shows a countdown.
// Components call `$effect(() => clock.use())` and read `clock.now`.
class Clock {
  now = $state(new Date());
  #users = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  use(): () => void {
    if (this.#users++ === 0) {
      this.now = new Date();
      this.#timer = setInterval(() => (this.now = new Date()), 1000);
    }
    return () => {
      if (--this.#users === 0) clearInterval(this.#timer);
    };
  }
}

export const clock = new Clock();
