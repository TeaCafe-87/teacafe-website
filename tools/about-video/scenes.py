FPS, LOOP = 30, 8
STOPS = [0, 3, 6, 9]
TURN = (.40, .62)
SPRITES = {'pine': ('left', 0, .1, .6)}
def S(image, **k): return dict(image=image, focus=(.5,.5), stand=(.5,.5,.86,0), arrive=(.5,.5,.97,-.15), leave=(.5,.55,.6,.5), air=(.9,.95,.99), mist=((.5,.5,1.2,.3,.6,1),), **k)
D=[S('1'),S('2',water=(((.2,.75),(.5,.75),(.5,1),(.2,1)),),shore=.7),S('3',leaves=(((0,.2),(.25,.2),(.25,.5),(0,.5)),)),S('4')]
FILMS={'day':dict(size=(1920,1080),scenes=D,passing=['pine','pine',None],shade=(1,1,1))}
