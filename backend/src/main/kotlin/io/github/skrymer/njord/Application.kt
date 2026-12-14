package io.github.skrymer.njord

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication
import org.springframework.context.annotation.PropertySource

@SpringBootApplication
@PropertySource("classpath:skrymer-ai-defaults.properties")
class Application

fun main(vararg args: String) {
	runApplication<Application>(*args)
}
