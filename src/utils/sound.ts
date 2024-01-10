import { Howl } from 'howler';

const clickSound = new Howl({
	src: '/sounds/click.ogg',
	volume: 0.05,
	onload: () => {
		document.addEventListener('mousedown', () => clickSound.play());
		document.addEventListener('click', () => clickSound.play());
		document.addEventListener('mouseup', () => clickSound.play());
	},
});
