"""The four paintings of the About page's film, and how the camera meets them.

Everything is a share of the painting. A pose is (centre x, centre y, width shown, push): push moves the camera in, so
near things slide away faster than far ones; it is 0 where the page stands still. leaves, water and falls are
outlines of what moves in a loop; mist is (x, y, width, height, strength, pace)."""
FPS, LOOP = 30, 8
STOPS = [0, 3, 6, 9]      # seconds where the film stands still: title, timeline, team, the last words (about.js too)
TURN = (.40, .62)         # the part of each move in which one painting becomes the next
PAPER = {'day': (217, 234, 244), 'night': (56, 37, 27)}   # BGR of --tc-paper on the page

VALLEY = dict(image='01-valley', focus=(.36, .55), arrive=(.48, .47, .95, -.1), stand=(.48, .47, .95, 0), leave=(.42, .52, .74, .42),
              leaves=(((.35, .45), (.49, .45), (.49, .62), (.35, .62)),), falls=(((.345, .62), (.37, .62), (.385, .77), (.36, .77)),),
              mist=((.3, .5, 1.1, .2, .55, 1), (.3, .8, 1.3, .2, .6, -1)))


def film(size, time, *scenes):
    night = '-night' if time == 'night' else ''
    return dict(size=size, scenes=[dict(s, image=s['image'] + night, paper=PAPER[time]) for s in scenes])


FILMS = {
    'day': film((1600, 900), 'day', VALLEY, VALLEY, VALLEY, VALLEY),
}
