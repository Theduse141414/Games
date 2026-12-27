import java.util.Properties

plugins { id("com.android.application") }

// Signaturschlüssel liegt außerhalb des Repos. Ohne ihn entsteht eine unsignierte Release-APK.
val key = Properties().apply {
    val f = rootProject.file("schluessel.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "app.behalt.karteikarten"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.behalt.karteikarten"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }
    signingConfigs {
        if (key.containsKey("datei")) create("release") {
            storeFile = rootProject.file(key.getProperty("datei"))
            storePassword = key.getProperty("passwort")
            keyAlias = key.getProperty("alias")
            keyPassword = key.getProperty("passwort")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
        debug { applicationIdSuffix = ".test" }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    lint { warningsAsErrors = false; abortOnError = true }
}

// Die Oberfläche ist die Web-App aus dem Ordner darüber; hier wird sie nur hineinkopiert.
abstract class CopyWeb : DefaultTask() {
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) abstract val web: ConfigurableFileCollection
    @get:Internal abstract val root: DirectoryProperty
    @get:OutputDirectory abstract val out: DirectoryProperty
    @get:javax.inject.Inject abstract val fs: FileSystemOperations
    @TaskAction fun run() {
        fs.sync {
            from(root) { include("index.html", "style.css", "icon.svg", "js/**", "fonts/**") }
            into(out.dir("web"))
        }
    }
}
val webRoot = rootProject.layout.projectDirectory.dir("..")
val copyWeb = tasks.register<CopyWeb>("copyWeb") {
    root.set(webRoot)
    web.from(webRoot.file("index.html"), webRoot.file("style.css"), webRoot.file("icon.svg"), webRoot.dir("js"), webRoot.dir("fonts"))
}
androidComponents { onVariants { v -> v.sources.assets?.addGeneratedSourceDirectory(copyWeb, CopyWeb::out) } }
