// Bibliothèques tierces exposées en global pour le reste du jeu (version serveur, via npm).
// La version « artifact » remplace ce fichier par un module vide et charge les mêmes bibliothèques depuis un CDN.
import * as THREE_NS from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {Delaunay} from 'd3-delaunay';

window.THREE = {...THREE_NS, OrbitControls, GLTFLoader};
window.d3 = {Delaunay};
window.CR_BACKEND = true;
