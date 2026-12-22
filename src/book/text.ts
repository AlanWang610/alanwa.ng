// Words moved from the site as it was, unchanged. Nothing here is new.
import type { SongKey } from './songs';

/** The sentence under each song's opening phrase: the old page intros. A song left empty has no line. */
export const INTRO: Record<SongKey, string> = {
  workouts:
    "I believe in cultivating the body daily through a combination of cardiovascular and strength training. Run and cycle more during the summer, swim and lift more during the winter. Here's a list of my favorite places to go to.",
  teaching:
    'I believe that if learning should be active, effective teaching that recreates and facilitates discovery in a group setting is more effective than teaching that optimizes for coverage. <a href="https://thedecisionlab.com/biases/hyperbolic-discounting" target="_blank" rel="noopener noreferrer">Late night office hours</a> in Quincy dining hall on the other hand...',
  projects: '',
  photography:
    'I believe in training the <a href="https://www.media.mit.edu/projects/gender-shades/overview/" target="_blank" rel="noopener noreferrer">algorithmic gaze</a> on diverse, real-world data.',
  writing:
    'I believe writing is the best way to maintain executive function and critical thinking skills in an environment of <a href="https://www.media.mit.edu/projects/your-brain-on-chatgpt/overview/" target="_blank" rel="noopener noreferrer">cognitive offloading</a>.',
  reading: '',
};

/** Meta descriptions, as they were. A page without one carries none. */
export const DESCRIPTION: Partial<Record<SongKey | 'lost', string>> = {
  teaching:
    'I believe that if learning should be active, effective teaching that recreates and facilitates discovery in a group setting is more effective than teaching that optimizes for coverage.',
  lost: 'Page not found.',
};

export const CONTACT = {
  intro: 'Feel free to contact me at the email below!',
  prompt: 'Attention is all you',
  submit: 'Reveal',
  wrong: 'Not quite, try again!',
  iv: 'yoOCB0q+g9BrqsrQ',
  ct: 'hcJXpN2ekywj+cKECjImuvPk2rYRiRKwoC57MQFco2SEQfRkXAo=',
};
export const LOST_LINE = 'This page does not exist.';
