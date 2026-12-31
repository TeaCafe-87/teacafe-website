"""The four paintings of the About page's film, and how the camera meets them.

Everything is a share of the painting. A pose is (centre x, centre y, width shown, push): push moves the camera in, so
near things slide away faster than far ones; it is 0 where the page stands still. leaves, water and falls are
outlines of what moves in a loop; mist is (x, y, width, height, strength, pace)."""
FPS, LOOP = 30, 8
STOPS = [0, 3, 6, 9]      # seconds where the film stands still: title, timeline, team, the last words (about.js too)
TURN = (.40, .62)         # the part of each move in which one painting becomes the next
PAPER = {'day': (217, 234, 244), 'night': (56, 37, 27)}   # BGR of --tc-paper on the page

# What moves in each painting, whatever the window.
VALLEY = dict(image='01-valley', focus=(.36, .55), leaves=(((.35, .45), (.49, .45), (.49, .62), (.35, .62)),),
              falls=(((.345, .62), (.37, .62), (.385, .77), (.36, .77)),), mist=((.3, .5, 1.1, .2, .55, 1), (.3, .8, 1.3, .2, .6, -1)))
STREAM = dict(image='02-stream', focus=(.52, .74), shore=.77,
              leaves=(((.46, .6), (.74, .6), (.74, .785), (.46, .785)), ((.78, .67), (.89, .67), (.89, .78), (.78, .78)), ((.07, .73), (.2, .73), (.2, .84), (.07, .84))),
              water=(((.31, .8), (.45, .8), (.6, .845), (.85, .87), (.85, .92), (.31, .92)),), mist=((.5, .72, 1.2, .12, .5, 1),))
TREE = dict(image='03-tree', focus=(.5, .66), leaves=(((0, .13), (.41, .13), (.41, .5), (0, .58)), ((.77, .37), (.98, .37), (.98, .66), (.77, .66))),
            mist=((.5, .66, 1.2, .14, .6, 1),))
HOME = dict(image='04-home', focus=(.5, .8), shore=.86, leaves=(((.3, .74), (.38, .74), (.38, .82), (.3, .82)), ((.55, .8), (.74, .8), (.74, .86), (.55, .86))),
            falls=(((.315, .83), (.336, .83), (.34, .9), (.318, .9)),), water=(((.37, .88), (.6, .88), (.6, .92), (.37, .92)),),
            mist=((.45, .78, 1.2, .16, .5, 1), (.55, .93, 1.3, .12, .5, -1)))


def film(size, time, *scenes):
    night = '-night' if time == 'night' else ''
    return dict(size=size, scenes=[dict(what, image=what['image'] + night, paper=PAPER[time], arrive=a, stand=s, leave=l) for what, a, s, l in scenes])


WIDE = [(VALLEY, None, (.48, .47, .95, 0), (.42, .52, .74, .42)),
        (STREAM, (.5, .5, 1.1, -.25), (.5, .55, .98, 0), (.6, .62, .72, .4)),
        (TREE, (.5, .46, 1.12, -.25), (.5, .5, .93, 0), (.5, .56, .74, .45)),
        (HOME, (.47, .7, .72, .3), (.5, .57, 1, 0), None)]
TALL = [(VALLEY, None, (.315, .14, .62, 0), (.34, .3, .5, .42)),
        (STREAM, (.6, .33, .68, -.25), (.62, .345, .58, 0), (.64, .5, .44, .4)),
        (TREE, (.32, .1, .63, -.25), (.275, .2, .54, 0), (.33, .36, .42, .45)),
        (HOME, (.33, .4, .5, .3), (.355, .1, .7, 0), None)]
FILMS = {time + shape: film(size, time, *poses) for time in PAPER for shape, size, poses in (('', (1600, 900), WIDE), ('-portrait', (810, 1440), TALL))}
