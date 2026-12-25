import mongoose from 'mongoose';
import {connect} from './db.js';
import {seedCatalogue} from './catalogue.js';
try {await connect();await seedCatalogue();}
finally {await mongoose.disconnect();}
