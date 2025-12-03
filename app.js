const express = require('express');
const multer = require('multer');
const path = require('path');
const { initializeDatabase } = require('./database');

const app = express();
const PORT = 3000;

let File;
initializeDatabase().then(model => {
    File = model;
}).catch(err => {
    console.error('Не удалось инициализировать БД:', err);
});

const storageConfig = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "uploads/");
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + path.extname(file.originalname);
        cb(null, uniqueName);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/gif',
        'image/webp',
        'image/svg+xml',
        'application/pdf'
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        const supportedTypes = ['JPEG', 'JPG', 'PNG', 'GIF', 'WebP', 'SVG', 'PDF'];
        const errorMsg = `Тип файла "${file.mimetype}" не поддерживается. ` +
                        `Разрешены: ${supportedTypes.join(', ')}`;
        cb(new Error(errorMsg), false);
    }
};

const upload = multer({
    storage: storageConfig,
    fileFilter: fileFilter,
    limits: {
        fileSize: 10 * 1024 * 1024
    }
});

app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.post('/upload', upload.single('filedata'), async (req, res) => {
    try {
        if (!req.file) {
            if (req.fileValidationError) {
                throw new Error(req.fileValidationError);
            }
            throw new Error('Файл не был загружен. Возможно, он отсутствует или превышает размер 10MB.');
        }

        const fileRecord = await File.create({
            originalName: req.file.originalname,
            fileName: req.file.filename,
            filePath: req.file.path,
            mimeType: req.file.mimetype,
            size: req.file.size,
            description: req.body.description || null
        });

        console.log('Файл сохранен в БД:', {
            id: fileRecord.id,
            name: fileRecord.originalName,
            type: fileRecord.mimeType,
            size: fileRecord.size
        });
        
        const successMsg = `Файл "${req.file.originalname}" успешно загружен! ID: ${fileRecord.id}`;
        res.redirect(`/?status=success&message=${encodeURIComponent(successMsg)}`);
        
    } catch (error) {
        console.error('Ошибка при загрузке:', error.message);
        
        if (req.file && req.file.path) {
            const fs = require('fs');
            fs.unlink(req.file.path, (err) => {
                if (err) console.error('Не удалось удалить файл:', err);
            });
        }
        
        res.redirect(`/?status=error&message=${encodeURIComponent(error.message)}`);
    }
});

app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.redirect(`/?status=error&message=${encodeURIComponent('Файл слишком большой. Максимальный размер: 10MB')}`);
        }
        return res.redirect(`/?status=error&message=${encodeURIComponent(error.message)}`);
    } else if (error) {
        return res.redirect(`/?status=error&message=${encodeURIComponent(error.message)}`);
    }
    next();
});

app.get('/api/files', async (req, res) => {
    try {
        const files = await File.findAll({
            order: [['createdAt', 'DESC']],
            attributes: ['id', 'originalName', 'fileName', 'mimeType', 'size', 'description', 'createdAt']
        });
        res.json(files);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/files/:id/download', async (req, res) => {
    try {
        const file = await File.findByPk(req.params.id);
        
        if (!file) {
            return res.status(404).send('Файл не найден');
        }
        
        const fs = require('fs');
        if (!fs.existsSync(file.filePath)) {
            return res.status(404).send('Файл отсутствует на сервере');
        }
        
        res.download(file.filePath, file.originalName);
    } catch (error) {
        res.status(500).send('Ошибка при скачивании файла');
    }
});

app.listen(PORT, () => {
    console.log(`Сервер запущен на http://localhost:${PORT}`);
    console.log(`Папка для загрузок: ${path.join(__dirname, 'uploads')}`);
    console.log(`Поддерживаемые типы файлов: JPEG, JPG, PNG, GIF, WebP, SVG, PDF`);
});